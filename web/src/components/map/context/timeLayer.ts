import * as maplibregl from '../../../lib/maplibre'
import { MAP_STATE } from '../../../lib/mapState'

/**
 * Tree cover loss, 2001 to 2025, drawn on the GPU as a MapLibre custom layer so the time slider is smooth at any zoom: the picture is kept as
 * two textures (a fine one of year-of-loss bytes, a coarse stack of cumulative shares for zoomed-out views) and the fragment shader decides
 * from the current time t what is lost, fading each block in during its year with a short bright flash. Moving t costs one uniform.
 * Data built by ingest/scripts/jharkhand/forest_time.py (Hansen et al. 2013, Global Forest Watch, CC BY 4.0).
 */

export interface ForestMeta {
  size: [number, number]
  coarse: { size: [number, number]; block: number; layers: number }
  frame: [number, number, number, number] // west, north, east, south (degrees)
  year0: number
  years: number
  canopy_pct: number
  state: { loss_km2: number[]; forest2000_km2: number }
  districts: Record<string, { loss_km2: number[]; forest2000_km2: number }>
  source: string
}

export interface ForestData { meta: ForestMeta; fine: Uint8Array; coarse: Uint8Array }

export const FOREST_LAYER_ID = 'ctx-forestloss'

/** The play head per map, so a layer that is (re)added after a style change starts at the right time, and the layer of each map. */
const forestTimes = new WeakMap<maplibregl.Map, number>()
const forestLayers = new WeakMap<maplibregl.Map, ForestTimeLayer>()
export function setForestTime(map: maplibregl.Map | null, t: number): void {
  if (!map) return
  forestTimes.set(map, t)
  forestLayers.get(map)?.setTime(t)
}
/** "all": everything lost so far; "year": only the loss of the year being shown (earlier years faint). */
export type ForestView = 'all' | 'year'
const forestViews = new WeakMap<maplibregl.Map, ForestView>()
export function setForestView(map: maplibregl.Map | null, view: ForestView): void {
  if (!map) return
  forestViews.set(map, view)
  map.triggerRepaint()
}

/** Hide the GPU layer without removing it (while the satellite pictures are shown instead). */
const forestHidden = new WeakSet<maplibregl.Map>()
export function setForestHidden(map: maplibregl.Map | null, hidden: boolean): void {
  if (!map) return
  if (hidden) forestHidden.add(map)
  else forestHidden.delete(map)
  map.triggerRepaint()
}
export function registerForestLayer(map: maplibregl.Map, layer: ForestTimeLayer): void {
  forestLayers.set(map, layer)
}
/** Three colours only: tree cover standing, tree cover lost, and loss of the last year or so (new loss starts amber and turns red). */
export const FOREST_STANDING = '#2E7D32'
/** Pink-magenta, not red: it stays clear beside green for colour-blind viewers and beside the rust of the iron ore mines. */
export const FOREST_LOST = '#C2185B'
export const FOREST_RECENT = '#FFB300'

/** The bytes of a gzip file. A server that adds Content-Encoding has already unpacked them, so look at the first two bytes before unpacking. */
async function gunzip(res: Response): Promise<Uint8Array> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const raw = new Uint8Array(await res.arrayBuffer())
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const dataCache = new Map<string, Promise<ForestData>>()
/** Fetch the picture, its coarse copy and the yearly figures (about 0.9 MB in all), once. */
export function loadForestData(base: string): Promise<ForestData> {
  let p = dataCache.get(base)
  if (!p) {
    p = (async () => {
      const [meta, fine, coarse] = await Promise.all([
        fetch(`${base}/forest_time.json`).then((r) => (r.ok ? (r.json() as Promise<ForestMeta>) : Promise.reject(new Error(`HTTP ${r.status}`)))),
        fetch(`${base}/forest_time.zbin`).then(gunzip),
        fetch(`${base}/forest_coarse.zbin`).then(gunzip),
      ])
      return { meta, fine, coarse }
    })()
    dataCache.set(base, p)
    p.catch(() => dataCache.delete(base))
  }
  return p
}

/** Halve a code picture: the latest loss in each 2 x 2 wins, then forest, then nothing (used only when a GPU cannot hold the full width). */
export function halveCodes(src: Uint8Array, w: number, h: number): { data: Uint8Array; w: number; h: number } {
  const nw = Math.ceil(w / 2)
  const nh = Math.ceil(h / 2)
  const out = new Uint8Array(nw * nh)
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let best = 0
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const xx = x * 2 + dx
          const yy = y * 2 + dy
          if (xx < w && yy < h) best = Math.max(best, src[yy * w + xx])
        }
      }
      out[y * nw + x] = best
    }
  }
  return { data: out, w: nw, h: nh }
}

const VERT = `#version 300 es
uniform mat4 u_matrix;
in vec2 a_pos;
out vec2 v_merc;
void main() {
  v_merc = a_pos;
  gl_Position = u_matrix * vec4(a_pos, 0.0, 1.0);
}`

const FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
uniform sampler2D u_fine;
uniform sampler2DArray u_coarse;
uniform vec4 u_frame;      // west, north, east, south in degrees
uniform ivec2 u_fine_size;
uniform ivec2 u_coarse_size;
uniform float u_t;
uniform float u_year0;
uniform float u_years;
uniform float u_zoom;
uniform float u_opacity;
uniform vec3 u_standing;
uniform vec3 u_lost;
uniform vec3 u_recent;
uniform float u_only;      // 1: show only the loss of the year being shown
uniform float u_exact;     // 1: zoomed out, pink is the share of the forest lost, with no widening (see coarseColor)
in vec2 v_merc;
out vec4 outColor;
const float PI = 3.14159265358979;
const vec4 WASH = vec4(0.96 * 0.58, 0.95 * 0.58, 0.92 * 0.58, 0.58);   // a pale wash over the base map, so only three colours speak

// how strongly something that happened "age" years ago still shows: a quick rise, then a fade over about a year and a half
float pulse(float age) {
  if (age <= 0.0) return 0.0;
  return smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.1, 1.7, age));
}

float decode(float v) { float s = v / 255.0; return s * s; }
float share(ivec2 ij, int layer) {
  return decode(texelFetch(u_coarse, ivec3(clamp(ij, ivec2(0), u_coarse_size - 1), layer), 0).r * 255.0);
}

// premultiplied "a over b"
vec4 over(vec4 a, vec4 b) { return a + b * (1.0 - a.a); }

// ---- zoomed out: coarse cells, and loss drawn about 2 screen pixels wider than it is, so a small patch is still seen ----------
// Where loss is large and scattered (Odisha) that widening paints whole regions, so there (u_exact) nothing is widened: the samples
// are averaged over about one screen pixel and pink is as strong as the share of the forest there that was lost.
vec4 coarseColor(vec2 uv, float mpp) {
  float x = clamp(u_t - u_year0, 0.0, u_years);
  int k = int(floor(x));
  float fr = x - float(k);
  int top = int(u_years);
  float cellM = 83.0 * 8.0;
  bool exact = u_exact > 0.5;
  float rc = clamp((exact ? 0.5 : 2.2) * mpp / cellM, 0.0, 4.0);   // screen pixels, in cells
  float lossSum = 0.0;
  float pastSum = 0.0;
  float forestSum = 0.0;
  float lossMax = 0.0;
  float pastMax = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 off = i == 0 ? vec2(0.0) : vec2(cos(float(i - 1) * 0.785398), sin(float(i - 1) * 0.785398)) * rc;
    ivec2 ij = ivec2((uv + off / vec2(u_coarse_size)) * vec2(u_coarse_size));
    float a = k == 0 ? 0.0 : share(ij, k);
    float b = share(ij, min(k + 1, top));
    forestSum += share(ij, 0);
    if (u_only > 0.5) {
      float am1 = k <= 1 ? 0.0 : share(ij, k - 1);
      float wNow = smoothstep(0.0, 0.3, fr);
      float now = wNow * max(b - a, 0.0) + (1.0 - wNow) * max(a - am1, 0.0);
      lossMax = max(lossMax, now);
      lossSum += now;
      pastMax = max(pastMax, a);
      pastSum += a;
    } else {
      lossMax = max(lossMax, mix(a, b, fr));
      lossSum += mix(a, b, fr);
    }
  }
  vec2 c = uv * vec2(u_coarse_size) - 0.5;
  ivec2 i0 = ivec2(floor(c));
  vec2 f2 = c - vec2(i0);
  float forestShare = mix(mix(share(i0, 0), share(i0 + ivec2(1, 0), 0), f2.x), mix(share(i0 + ivec2(0, 1), 0), share(i0 + ivec2(1, 1), 0), f2.x), f2.y);
  float fa = 0.62 * smoothstep(0.02, 0.35, forestShare);
  float la = 0.95 * smoothstep(0.0004, 0.03, lossMax);
  float pa = u_only > 0.5 ? 0.22 * smoothstep(0.0004, 0.03, pastMax) : 0.0;
  if (exact) {
    float forestMean = max(forestSum, 0.0001);
    float wooded = smoothstep(0.02, 0.35, forestSum / 9.0);
    fa = 0.62 * wooded;
    la = 0.95 * wooded * clamp(lossSum / forestMean, 0.0, 1.0);
    pa = u_only > 0.5 ? 0.22 * wooded * clamp(pastSum / forestMean, 0.0, 1.0) : 0.0;
  }
  return over(vec4(u_lost * la, la), over(vec4(u_lost * pa, pa), over(vec4(u_standing * fa, fa), WASH)));
}

// ---- zoomed in: the 90 m blocks themselves; new loss starts amber with a soft halo and turns red over about a year and a half ---
float codeAt(ivec2 ij) {
  return floor(texelFetch(u_fine, clamp(ij, ivec2(0), u_fine_size - 1), 0).r * 255.0 + 0.5);
}

vec4 fineColor(vec2 uv) {
  ivec2 ij = ivec2(uv * vec2(u_fine_size));
  float code = codeAt(ij);
  vec4 forest = code >= 1.0 ? vec4(u_standing * 0.62, 0.62) : vec4(0.0);
  vec4 lost = vec4(0.0);
  if (code >= 2.0) {
    float age = u_t - (u_year0 + (code - 2.0));
    if (age > 0.0) {
      float appear = smoothstep(0.0, 0.3, age);
      if (u_only > 0.5) {
        // only this year's loss at full strength; earlier years faint
        float inYear = appear * (1.0 - smoothstep(1.0, 1.3, age));
        float past = 0.22 * smoothstep(1.0, 1.3, age);
        lost = vec4(mix(u_recent, u_lost, smoothstep(0.0, 0.8, age)) * 0.95, 0.95) * inYear + vec4(u_lost * past, past);
      } else {
        lost = vec4(mix(u_recent, u_lost, smoothstep(0.0, 1.6, age)) * 0.95, 0.95) * appear;
      }
    }
  }
  // a halo around loss from the last year or so, fading with distance
  float g = 0.0;
  for (int k = 0; k < 3; k++) {
    float r = 1.5 + float(k) * 2.0;
    float w = 1.0 - float(k) * 0.28;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      float c2 = codeAt(ij + ivec2(round(vec2(cos(a), sin(a)) * r)));
      if (c2 >= 2.0) g = max(g, pulse(u_t - (u_year0 + c2 - 2.0)) * w);
    }
  }
  if (code >= 2.0) g = max(g, pulse(u_t - (u_year0 + code - 2.0)));
  vec4 halo = vec4(u_recent * g * 0.7, g * 0.7);
  return over(lost, over(halo, over(forest, WASH)));
}

void main() {
  float lng = v_merc.x * 360.0 - 180.0;
  float lat = degrees(atan(sinh(PI * (1.0 - 2.0 * v_merc.y))));
  vec2 uv = vec2((lng - u_frame.x) / (u_frame.z - u_frame.x), (u_frame.y - lat) / (u_frame.y - u_frame.w));
  float mpp = 78271.517 * cos(radians(lat)) / exp2(u_zoom);   // metres per screen pixel
  vec4 c;
  if (u_zoom >= 9.6) c = fineColor(uv);
  else if (u_zoom <= 8.6) c = coarseColor(uv, mpp);
  else c = mix(coarseColor(uv, mpp), fineColor(uv), smoothstep(8.6, 9.6, u_zoom));
  outColor = c * u_opacity;
}`

const hex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)
  if (!sh) throw new Error('no shader')
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(sh)}`)
  return sh
}

export class ForestTimeLayer implements maplibregl.CustomLayerInterface {
  readonly id = FOREST_LAYER_ID
  readonly type = 'custom' as const
  readonly renderingMode = '2d' as const
  private map: maplibregl.Map | null = null
  private program: WebGLProgram | null = null
  private buffer: WebGLBuffer | null = null
  private vao: WebGLVertexArrayObject | null = null
  private fineTex: WebGLTexture | null = null
  private coarseTex: WebGLTexture | null = null
  private fineSize: [number, number] = [1, 1]
  private t: number
  private uniforms: Record<string, WebGLUniformLocation | null> = {}
  private matrixKey = 'u_matrix'
  failed = false

  constructor(private data: ForestData) {
    this.t = data.meta.year0 + data.meta.years
  }

  setTime(t: number): void {
    this.t = t
    this.map?.triggerRepaint()
  }

  onAdd(map: maplibregl.Map, gl: WebGL2RenderingContext): void {
    this.map = map
    this.t = forestTimes.get(map) ?? this.t
    try {
      this.init(gl)
    } catch (e) {
      this.failed = true
      console.warn('[ForestTimeLayer]', e)
    }
  }

  private init(gl: WebGL2RenderingContext): void {
    const { meta } = this.data
    const prog = gl.createProgram()
    if (!prog) throw new Error('no program')
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(prog)}`)
    this.program = prog
    for (const n of ['u_matrix', 'u_fine', 'u_coarse', 'u_frame', 'u_fine_size', 'u_coarse_size', 'u_t', 'u_year0', 'u_years', 'u_zoom', 'u_opacity', 'u_standing', 'u_lost', 'u_recent', 'u_only', 'u_exact']) {
      this.uniforms[n] = gl.getUniformLocation(prog, n)
    }
    // the picture's frame as a quad in Web Mercator (0..1) coordinates
    const [w, n, e, s] = meta.frame
    const nw = maplibregl.MercatorCoordinate.fromLngLat([w, n])
    const se = maplibregl.MercatorCoordinate.fromLngLat([e, s])
    this.buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([nw.x, nw.y, se.x, nw.y, nw.x, se.y, se.x, se.y]), gl.STATIC_DRAW)
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    const loc = gl.getAttribLocation(prog, 'a_pos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)

    // textures (byte rows are not multiples of 4: unpack alignment 1)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    let [fw, fh] = meta.size
    let fine = this.data.fine
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    while (fw > max || fh > max) {
      const r = halveCodes(fine, fw, fh)
      fine = r.data
      fw = r.w
      fh = r.h
    }
    this.fineSize = [fw, fh]
    this.fineTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.fineTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, fw, fh, 0, gl.RED, gl.UNSIGNED_BYTE, fine)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const [cw, ch] = meta.coarse.size
    this.coarseTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.coarseTex)
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, cw, ch, meta.coarse.layers, 0, gl.RED, gl.UNSIGNED_BYTE, this.data.coarse)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  }

  render(gl: WebGL2RenderingContext, args: maplibregl.CustomRenderMethodInput): void {
    if (this.failed || !this.program || !this.map || forestHidden.has(this.map)) return
    const { meta } = this.data
    const u = this.uniforms
    gl.useProgram(this.program)
    gl.uniformMatrix4fv(u[this.matrixKey], false, new Float32Array(args.defaultProjectionData.mainMatrix as ArrayLike<number>))
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.fineTex)
    gl.uniform1i(u.u_fine, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.coarseTex)
    gl.uniform1i(u.u_coarse, 1)
    gl.uniform4f(u.u_frame, meta.frame[0], meta.frame[1], meta.frame[2], meta.frame[3])
    gl.uniform2i(u.u_fine_size, this.fineSize[0], this.fineSize[1])
    gl.uniform2i(u.u_coarse_size, meta.coarse.size[0], meta.coarse.size[1])
    gl.uniform1f(u.u_t, this.t)
    gl.uniform1f(u.u_year0, meta.year0)
    gl.uniform1f(u.u_years, meta.years)
    gl.uniform1f(u.u_zoom, this.map.getZoom())
    gl.uniform1f(u.u_opacity, 1)
    gl.uniform3fv(u.u_standing, hex(FOREST_STANDING))
    gl.uniform3fv(u.u_lost, hex(FOREST_LOST))
    gl.uniform3fv(u.u_recent, hex(FOREST_RECENT))
    gl.uniform1f(u.u_only, forestViews.get(this.map) === 'year' ? 1 : 0)
    gl.uniform1f(u.u_exact, MAP_STATE.full ? 0 : 1)
    gl.bindVertexArray(this.vao)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)
    gl.activeTexture(gl.TEXTURE0)
  }

  onRemove(_map: maplibregl.Map, gl: WebGL2RenderingContext): void {
    if (this.program) gl.deleteProgram(this.program)
    if (this.buffer) gl.deleteBuffer(this.buffer)
    if (this.vao) gl.deleteVertexArray(this.vao)
    if (this.fineTex) gl.deleteTexture(this.fineTex)
    if (this.coarseTex) gl.deleteTexture(this.coarseTex)
    this.program = null
    this.map = null
  }
}

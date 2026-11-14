"""Candidate source and receptor map around Nichitpur, from the platform's own data layers (web/public/city-packs/jharkhand). Nothing here is a surveyed road or a verified source:
it lists what the existing layers show within RADIUS_KM of the GEM/platform point for 'Nichitpur Coal Mine' (an approximate mine location, not a haul-road trace), so a site visit can verify or discard each item.
Writes nichitpur/candidate_features.csv and outputs/nichitpur_candidate_map.png"""
import json, math
from pathlib import Path
import pandas as pd
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
ROOT = Path(__file__).resolve().parent.parent; L = ROOT.parent.parent / "web" / "public" / "city-packs" / "jharkhand"
C = (86.35639, 23.80031); RADIUS_KM = 6.0
def xy(lon, lat): return ((lon - C[0]) * 111.32 * math.cos(math.radians(C[1])), (lat - C[1]) * 110.57)
def rep(g):
    t = g["type"]
    if t == "Point": return [g["coordinates"]]
    flat = []
    def walk(c):
        if isinstance(c[0], (int, float)): flat.append(c)
        else:
            for k in c: walk(k)
    walk(g["coordinates"]); return flat
rows = []
LAYERS = {"coalmines": "Coal mine (GEM/platform point)", "mining": "Mining area seen in satellite", "coalplants": "Coal power plant", "brickyards": "Brick kiln", "steelplants": "Steel plant", "airmonitors": "Air monitor (register)",
          "monitors": "Monitor (any medium)", "railways": "Railway", "roads": "Road", "places": "Place", "facilities": "Facility (school, health, panchayat ...)", "cementplants": "Cement plant", "sources": "Other source layer"}
for key, label in LAYERS.items():
    f = L / f"{key}.geojson"
    if not f.exists(): continue
    for ft in json.load(open(f))["features"]:
        pts = rep(ft["geometry"])
        best = min(pts, key=lambda p: math.hypot(*xy(p[0], p[1])))
        dx, dy = xy(best[0], best[1]); dist = math.hypot(dx, dy)
        if dist <= RADIUS_KM:
            pr = ft["properties"]; nm = pr.get("name") or pr.get("label") or pr.get("mineral") or pr.get("type") or ""
            rows.append(dict(layer=key, what=label, name=nm, nearest_point_km=round(dist, 2), bearing_deg=round((math.degrees(math.atan2(dx, dy)) + 360) % 360), lon=round(best[0], 5), lat=round(best[1], 5),
                             detail=json.dumps({k: v for k, v in pr.items() if k not in ("name",) and v not in (None, "")}, ensure_ascii=False)[:200]))
df = pd.DataFrame(rows).sort_values(["layer", "nearest_point_km"]); (ROOT / "nichitpur").mkdir(exist_ok=True); df.to_csv(ROOT / "nichitpur" / "candidate_features.csv", index=False)
print(df.groupby("layer").size().to_string())
fig, ax = plt.subplots(figsize=(8.5, 8.5))
colors = {"coalmines": "#222", "mining": "#8c6d46", "brickyards": "#d1495b", "coalplants": "#6a3d9a", "monitors": "#1b6ca8", "airmonitors": "#1b6ca8", "railways": "#555", "roads": "#aaa", "facilities": "#6c757d", "places": "#2a9d8f", "steelplants": "#6a3d9a", "cementplants": "#6a3d9a"}
for key in ("roads", "railways"):
    f = L / f"{key}.geojson"
    if not f.exists(): continue
    for ft in json.load(open(f))["features"]:
        g = ft["geometry"]; lines = [g["coordinates"]] if g["type"] == "LineString" else (g["coordinates"] if g["type"] == "MultiLineString" else [])
        for ln in lines:
            p = [xy(a[0], a[1]) for a in ln]
            if any(abs(a) < RADIUS_KM + 1 and abs(b) < RADIUS_KM + 1 for a, b in p): ax.plot([a for a, b in p], [b for a, b in p], color=colors[key], lw=0.8 if key == "roads" else 1.6, zorder=1)
for key in ("mining", "brickyards", "facilities", "places", "monitors", "airmonitors", "coalplants", "coalmines"):
    s = df[df.layer == key]
    if len(s):
        pts = [xy(r.lon, r.lat) for r in s.itertuples()]; ax.scatter([a for a, b in pts], [b for a, b in pts], s={"facilities": 6, "places": 30, "coalmines": 90}.get(key, 28), c=colors[key], label=f"{LAYERS[key]} ({len(s)})", zorder=3, alpha=0.85)
for r in df[df.layer == "coalmines"].itertuples():
    x, y = xy(r.lon, r.lat); ax.annotate(r.name, (x, y), fontsize=7, xytext=(4, 4), textcoords="offset points")
for r in df[df.layer.isin(["places"])].itertuples():
    x, y = xy(r.lon, r.lat); ax.annotate(r.name, (x, y), fontsize=6, color="#2a9d8f", xytext=(3, -8), textcoords="offset points")
for rr in (2, 4, 6): ax.add_patch(plt.Circle((0, 0), rr, fill=False, ls=":", color="#999"))
ax.set(xlim=(-RADIUS_KM, RADIUS_KM), ylim=(-RADIUS_KM, RADIUS_KM), aspect="equal", xlabel="east of the Nichitpur point, km", ylabel="north, km"); ax.legend(fontsize=7, loc="lower left", frameon=True)
ax.set_title("CANDIDATE sources and receptors near Nichitpur from the platform's layers\nNOT a surveyed haul-road map: the mine is one approximate point; no haul road is drawn", fontsize=9, color="#a33")
fig.tight_layout(); fig.savefig(ROOT / "outputs" / "nichitpur_candidate_map.png", dpi=130)

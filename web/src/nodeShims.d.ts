// Just enough of Node's file and zip functions for the real-grid test (src/lib/hydroValidation.test.ts); the app itself never loads these.
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function existsSync(path: string): boolean
  export function writeFileSync(path: string, data: string): void
}
declare module 'node:zlib' {
  export function gunzipSync(data: Uint8Array): Uint8Array
}

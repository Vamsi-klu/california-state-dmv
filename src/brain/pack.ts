const toText = (b: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode.apply(null, b.subarray(i, i + 4096) as unknown as number[])
  return btoa(s)
}
const toBytes = (s: string): Uint8Array<ArrayBuffer> => {
  const raw = atob(s), b = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i)
  return b
}

/** Numbers as text and back, bit for bit. */
export const pack = (f: Float32Array): string => toText(new Uint8Array(f.buffer, f.byteOffset, f.byteLength))
export const unpack = (s: string): Float32Array => { const b = toBytes(s); return new Float32Array(b.buffer, 0, b.length >> 2) }

/** The trained weights are kept in 16 bits, half the size. Good to about four digits. */
export const packHalf = (f: Float32Array): string => {
  const top = f.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-9)
  const n = Int16Array.from(f, (x) => Math.round((x / top) * 32767))
  return `${top.toPrecision(8)}|${toText(new Uint8Array(n.buffer))}`
}
export const unpackHalf = (s: string): Float32Array => {
  const at = s.indexOf('|'), top = Number(s.slice(0, at)), b = toBytes(s.slice(at + 1))
  return Float32Array.from(new Int16Array(b.buffer, 0, b.length >> 1), (v) => (v / 32767) * top)
}
/** One block for several arrays, and back again. */
export const join = (parts: Float32Array[]): Float32Array => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

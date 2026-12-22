export type Rand = () => number

/** Repeatable random numbers: the same seed always gives the same sequence. */
export const seeded = (seed: number): Rand => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const normal = (r: Rand): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())

export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x))
export const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x))
export const logit = (p: number): number => { const q = clamp(p, 0.005, 0.995); return Math.log(q / (1 - q)) }
/** How surprising an outcome was. 0 means fully expected. */
export const logLoss = (p: number, ok: boolean): number => -Math.log(clamp(ok ? p : 1 - p, 0.005, 1))

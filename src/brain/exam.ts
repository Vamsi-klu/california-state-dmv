import { seeded } from './rand.ts'

/** Chance of every score, from the chance of getting each question right. */
export const scoreOdds = (ps: ArrayLike<number>): Float64Array => {
  const d = new Float64Array(ps.length + 1)
  d[0] = 1
  for (let i = 0; i < ps.length; i++) for (let s = i + 1; s >= 0; s--) d[s] = d[s] * (1 - ps[i]) + (s ? d[s - 1] * ps[i] : 0)
  return d
}
export const passOdds = (ps: ArrayLike<number>, need: number): number => { const d = scoreOdds(ps); let s = 0; for (let i = need; i < d.length; i++) s += d[i]; return Math.min(1, s) }

/** Share of a bell curve below `x`. */
export const bell = (x: number): number => {
  const t = 1 / (1 + 0.2316419 * Math.abs(x))
  const tail = 0.3989422804 * Math.exp((-x * x) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return x > 0 ? 1 - tail : tail
}
/** The same, going the other way. */
export const bellAt = (p: number): number => {
  const q = p < 0.5 ? p : 1 - p, t = Math.sqrt(-2 * Math.log(q))
  const x = t - (2.515517 + t * (0.802853 + t * 0.010328)) / (1 + t * (1.432788 + t * (0.189269 + t * 0.001308)))
  return p < 0.5 ? -x : x
}
const sheets = new Map<string, Float64Array[]>()
/**
 * Draws from several bell curves at once, one column each. Every column covers its curve evenly, in a shuffled order of its own, so a few draws are enough and lean to no side.
 * Of some shuffles it takes the one that goes least with the columns before it, and the first five columns get the most tries. The numbers are always the same, so a forecast moves only when the learner does.
 */
export const evenDraws = (draws: number, columns: number): Float64Array[] => {
  const key = `${draws} ${columns}`, kept = sheets.get(key)
  if (kept) return kept
  const r = seeded(3), one = Float64Array.from({ length: draws }, (_, i) => bellAt((i + 0.5) / draws)), size = Math.sqrt(one.reduce((s, x) => s + x * x, 0) / draws), out: Float64Array[] = []
  for (let c = 0; c < columns; c++) {
    let best = one, least = Infinity
    for (let k = 0; k < (c === 0 ? 1 : c < 5 ? 40 : 2); k++) {
      const x = one.map((v) => v / size)
      for (let i = draws - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), v = x[i]; x[i] = x[j]; x[j] = v }
      let alike = 0
      for (const y of out) { let a = 0; for (let i = 0; i < draws; i++) a += x[i] * y[i]; alike += a * a }
      if (alike < least) { least = alike; best = x }
    }
    out.push(best)
  }
  sheets.set(key, out)
  return out
}
/** Close to `passOdds`, and much faster. `sum` is the expected score and `spread` its variance. */
export const quickPass = (sum: number, spread: number, need: number): number => bell((sum - need + 0.5) / Math.sqrt(Math.max(0.05, spread)))

/** A likely range for a share, such as 7 right out of 9 (Wilson score interval, 80%). */
export const likelyRange = (right: number, total: number, z = 1.28): [number, number] => {
  if (!total) return [0, 1]
  const p = right / total, n = total, k = 1 + (z * z) / n
  const mid = (p + (z * z) / (2 * n)) / k, half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / k
  return [Math.max(0, mid - half), Math.min(1, mid + half)]
}

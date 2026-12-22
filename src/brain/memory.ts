import { clamp } from './rand.ts'

/**
 * How fast a memory fades: FSRS-7, with its published default parameters.
 * https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
 * It was made for gaps of any length, also minutes and hours, which is what a week of practice looks like.
 */
const W = [
  0.1104, 2.2395, 3.9221, 11.7841, 6.1686, 0.6457, 3.6807, 1.9795, 0, 1.3826, 0.7024, 0.5999, 0.8146, 0.6398, 1, 1.3207, 0.6707,
  3.8668, 0.4416, 0.0934, 1.8631, 0.6162, 1.0869, 0.1567, 0.0801, 0.2421, 0.9464, 0.1433, 0.7145, 0, 0.5667, 0.3734, 0.5333, 0.3048,
] as const

/** 1 forgot, 2 right but with effort, 3 right, 4 right at once. */
export type Grade = 1 | 2 | 3 | 4
/** Long-term and short-term stability in days, and difficulty from 1 to 10. */
export interface Memory { long: number; short: number; d: number }

const LONG_F = W[26] ** (-1 / W[24]) - 1
const startD = (g: Grade): number => W[4] - Math.exp(W[5] * (g - 1)) + 1

const shortRecall = (m: Memory, days: number): number => {
  const d = W[23] * m.short ** (W[33] - 0.3)
  return (1 + (W[25] ** (-1 / d) - 1) * (days / m.short)) ** -d
}
/** Chance that something learned is still there after `days`. */
export const recall = (m: Memory, days: number): number => {
  if (days <= 0) return 1
  const long = (1 + LONG_F * (days / m.long) * Math.exp((W[32] - 0.3) * (m.d - 5))) ** -W[24]
  const wl = W[28] * m.long ** W[30] * Math.exp((W[31] - 0.5) * (m.d - 5))
  /* W[29] is 0, so the weight of the short-term curve is the same for every memory. */
  return (W[27] * shortRecall(m, days) + wl * long) / (W[27] + wl)
}

export const firstMemory = (g: Grade): Memory => ({ long: W[g - 1], short: 0.8 * W[g - 1], d: clamp(startD(g), 1, 10) })

const grow = (a: 7 | 15, s: number, d: number, r: number, g: Grade): number =>
  s * (1 + Math.exp(W[a] - 1.5) * (11 - d) * s ** -W[a + 1] * (Math.exp((1 - r) * W[a + 2]) - 1) * (g === 2 ? W[a + 6] : 1) * (g === 4 ? W[a + 7] : 1))
const lapse = (a: 7 | 15, s: number, r: number): number => Math.min(s, W[a + 3] * ((s + 1) ** W[a + 4] - 1) * Math.exp((1 - r) * W[a + 5]))

/** The memory after being asked again. Remembering something that was nearly gone strengthens it the most. */
export const reviewMemory = (m: Memory, days: number, g: Grade): Memory => {
  const r = recall(m, days)
  const rs = shortRecall(m, Math.max(days, 0))
  let long: number
  let short: number
  if (g === 1) { long = lapse(7, m.long, r); short = Math.min(lapse(15, m.short, rs), 0.8 * long) } else { long = grow(7, m.long, m.d, r, g); short = grow(15, m.short, m.d, rs, g) }
  const change = -W[6] * (g - 3) * ((10 - m.d) / 9) * (g === 1 ? r + 0.1 : 1)
  return { long: clamp(long, 0.001, 3650), short: clamp(short, 0.001, 3650), d: clamp(0.01 * startD(4) + 0.99 * (m.d + change), 1, 10) }
}

/** Something known from before, such as what a red light means. It hardly fades within weeks. */
export const KNOWN: Memory = { long: 40, short: 32, d: 2 }

const between = (a: Memory, b: Memory, x: number): Memory => ({ long: a.long ** x * b.long ** (1 - x), short: a.short ** x * b.short ** (1 - x), d: x * a.d + (1 - x) * b.d })
/**
 * One memory in place of two possible ones: `a` with chance `share`, `b` otherwise.
 * It is chosen so that the chance to remember after `days` is the average of the two, by the learner's own curve.
 */
export const blend = (a: Memory, b: Memory, share: number, days: number, holds = recall): Memory => {
  if (share <= 0.001) return b
  if (share >= 0.999) return a
  const ra = holds(a, days), rb = holds(b, days), goal = share * ra + (1 - share) * rb
  if (Math.abs(ra - rb) < 1e-4) return between(a, b, share)
  let lo = 0, hi = 1, x = share
  for (let i = 0; i < 9; i++) { if ((holds(between(a, b, x), days) - goal) * (ra - rb) > 0) hi = x; else lo = x; x = (lo + hi) / 2 }
  return between(a, b, x)
}

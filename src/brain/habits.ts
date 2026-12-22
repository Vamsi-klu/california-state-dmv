import { KINDS } from './brain.ts'
import type { Answer, Kind, Step } from './brain.ts'

/** Answers in one situation: how many, how many right, and how many right ones the models expected there. */
export interface Tally { n: number; ok: number; p: number }
/** When and how this learner does better or worse than the difficulty of the questions explains. */
export interface Habits {
  /** Morning (5 to 12), afternoon (to 17), evening (to 22), night. */
  hour: Tally[]
  /** Questions 1 to 10, 11 to 20, 21 to 30 and later in a sitting. */
  place: Tally[]
  /** Faster than usual, normal, slower than usual. */
  speed: Tally[]
  /** Kept the first answer, changed it. */
  change: Tally[]
  /** Explanation read for under 1.5 seconds, up to 5, longer. Counted the next time the same thing is asked. */
  reading: Tally[]
  kind: Record<Kind, Tally>
}
const none = (n: number): Tally[] => Array.from({ length: n }, () => ({ n: 0, ok: 0, p: 0 }))
export const freshHabits = (): Habits => ({ hour: none(4), place: none(4), speed: none(3), change: none(2), reading: none(3), kind: Object.fromEntries(KINDS.map((k) => [k, none(1)[0]])) as Record<Kind, Tally> })

/** `pos` is the place in the sitting, from 1. `read` is how long the explanation was read the last time this was asked. */
export const addHabit = (h: Habits, a: Answer, s: Step, pos: number, read?: number) => {
  if (a.taught) return
  const add = (t: Tally) => { t.n++; t.ok += a.ok ? 1 : 0; t.p += s.p }
  add(h.hour[a.hour >= 5 && a.hour < 12 ? 0 : a.hour >= 12 && a.hour < 17 ? 1 : a.hour >= 17 && a.hour < 22 ? 2 : 3])
  add(h.place[Math.max(0, Math.min(3, Math.floor((pos - 1) / 10)))])
  if (s.z !== undefined) add(h.speed[s.z < -0.7 ? 0 : s.z > 0.7 ? 2 : 1])
  if (a.switches !== undefined) add(h.change[a.switches ? 1 : 0])
  if (read !== undefined) add(h.reading[read < 1500 ? 0 : read < 5000 ? 1 : 2])
  add(h.kind[a.kind])
}

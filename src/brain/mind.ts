import type { Bank } from '../../bank/types.ts'
import { Brain, HIDDEN, Q_SIZE, X_SIZE } from './brain.ts'
import type { Answer, Guess, Pending, Starter, Trace } from './brain.ts'
import { Coach, MOVES, S_SIZE } from './coach.ts'
import { buildCourse } from './course.ts'
import type { Course } from './course.ts'
import { freshHabits } from './habits.ts'
import type { Habits, Tally } from './habits.ts'
import { join, pack, unpack, unpackHalf } from './pack.ts'
import { WEIGHTS } from './weights.ts'

/** The exam forecast at one moment, for the progress line. */
export interface Point { at: number; n: number; pass: number; low: number; high: number; score: number }
/** Everything the instructor knows about one learner. */
export interface Mind { course: Course; brain: Brain; coach: Coach; habits: Habits; line: Point[] }

/** Changes with the shape of the models or their trained weights. Then a saved mind no longer fits, and is built again from the saved answers. */
export const MIND_VERSION = `3-${Q_SIZE}.${X_SIZE}.${HIDDEN}.${S_SIZE}-${WEIGHTS.version}`

const starter: Starter | undefined = WEIGHTS.network ? { regression: unpackHalf(WEIGHTS.regression), network: unpackHalf(WEIGHTS.network) } : undefined
const values = WEIGHTS.values ? unpackHalf(WEIGHTS.values) : undefined

type Content = Pick<Bank, 'topics' | 'facts'>
/** A mind that knows nothing about the learner yet. With `now`, forecasts made before the first answer already count what will fade until the exam. */
export const newMind = (bank: Content, now = 0): Mind => {
  const course = buildCourse(bank)
  const brain = new Brain(course, starter)
  brain.born = now
  return { course, brain, coach: new Coach(brain, values), habits: freshHabits(), line: [] }
}

const LINE = 200
/** Adds a point to the progress line. A long line loses every second point of its older half. */
export const addPoint = (m: Mind, p: Point) => {
  m.line.push(p)
  if (m.line.length > LINE) m.line = m.line.filter((_, i) => i >= LINE / 2 || i % 2 === 0)
}

/* ---------- Saving ---------- */

/** Older answers than these are not saved for replay. They have done their part. */
const REPLAY = 40
type Row = [id: string, long: number, short: number, d: number, k: number, was: number, at: number, n: number, r: number, ok: number, pos: number, run: number, q: string, move: number, missed: number | null, read: number | null, by: number]
type Pair = [mean: number, v: number]
type Waiting = Omit<Pending, 'q'> & { q: string }

/** A mind as plain data, at most about 150,000 characters. Facts and topics are kept by name, so the question bank may change. */
export interface SavedMind {
  v: string
  /** Answers taken in. */
  n: number
  born: number
  brain: {
    people: Pair[]; owned: [said: number, of: number]; topics: Record<string, [mean: number, v: number, rate: number]>; right: number; fast: number; slow: number; sitting: Brain['sitting']
    share: number[]; loss: number[]; miss: number[]; base: number; joint: number; jointMiss: number; bins: Brain['bins']
    traces: Row[]; recent: [id: string, again: number, taught: number][]; regression: string; network: string; h: string; past: string; ys: string; pending?: Waiting
  }
  coach: { values: string; effects: [mean: number, v: number, n: number][]; used: number[]; turns: string; notes: [move: number, reward: number, end: number, open: string][]; open?: { s: string; move: number; reward: number } }
  habits: Habits
  line: number[][]
}

const pair = (g: Guess): Pair => [g.mean, g.v]
const short = (x: number) => Number(x.toPrecision(4))

/** Left out on purpose: replay older than 40 answers, and the way back for `amend`. */
export const saveMind = ({ course, brain: B, coach: C, habits, line }: Mind): SavedMind => {
  const past = B.history.slice(-REPLAY), turns = C.turns.slice(-REPLAY)
  return {
    v: MIND_VERSION, n: B.n, born: B.born,
    brain: {
      people: [B.ability, B.keep, B.learn, B.care, B.pace].map(pair), owned: [B.owned.said, B.owned.of], topics: Object.fromEntries(course.topics.map((id, i) => [id, [B.topics[i].mean, B.topics[i].v, B.topicRate[i]]])),
      right: B.right, fast: B.fast, slow: B.slow, sitting: { ...B.sitting }, share: [...B.share], loss: [...B.loss], miss: [...B.miss], base: B.baseLoss, joint: B.jointLoss, jointMiss: B.jointMiss, bins: B.bins.map((b) => ({ ...b })),
      traces: B.traces.flatMap((t, i): Row[] => (t ? [[course.units[i].id, t.m.long, t.m.short, t.m.d, t.k, t.was, t.at, t.n, t.r, t.ok ? 1 : 0, t.pos, t.run, t.q, t.move, t.missed ?? null, t.read ?? null, t.by]] : [])),
      recent: B.recent.map((x) => [course.units[x.unit].id, x.again ? 1 : 0, x.taught ? 1 : 0]), regression: pack(B.regression.w), network: pack(B.network.p.w), h: pack(B.h), past: pack(join(past.flatMap((p) => [p.x, p.q, p.h]))), ys: past.map((p) => (p.y < 0 ? '-' : p.y)).join(''),
      ...(B.pending ? { pending: { ...B.pending, a: { ...B.pending.a }, q: pack(B.pending.q) } } : {}),
    },
    coach: {
      values: pack(C.values.p.w), effects: C.effects.map((e) => [e.g.mean, e.g.v, e.n]), used: [...C.used], turns: pack(join(turns.flatMap((t) => [t.s, t.next]))),
      notes: turns.map((t) => [t.move, t.reward, t.end ? 1 : 0, t.open.map(Number).join('')]), ...(C.open ? { open: { ...C.open, s: pack(C.open.s) } } : {}),
    },
    habits: structuredClone(habits), line: line.map((p) => [p.at, p.n, short(p.pass), short(p.low), short(p.high), short(p.score)]),
  }
}

/* ---------- Loading ---------- */

class Damaged extends Error {}
const must = (ok: boolean): void => { if (!ok) throw new Damaged() }
const num = (x: unknown): number => { must(typeof x === 'number' && Number.isFinite(x)); return x as number }
const nums = (x: unknown, n: number): number[] => { must(Array.isArray(x) && x.length === n); return (x as unknown[]).map(num) }
const floats = (x: unknown, n: number): Float32Array => { must(typeof x === 'string'); const f = unpack(x as string); must(f.length === n && f.every(Number.isFinite)); return f }
const guess = (x: unknown): Guess => { const [mean, v] = nums(x, 2); must(v > 0); return { mean, v } }
const tally = (x: Tally): Tally => ({ n: num(x.n), ok: num(x.ok), p: num(x.p) })
const cut = (f: Float32Array, sizes: number[], rows: number): Float32Array[][] => {
  let at = 0
  return Array.from({ length: rows }, () => sizes.map((n) => f.slice(at, (at += n))))
}

const fill = (m: Mind, s: SavedMind) => {
  const { course, brain: B, coach: C } = m, b = s.brain, c = s.coach
  B.n = num(s.n); B.born = num(s.born); B.right = num(b.right); B.fast = num(b.fast); B.slow = num(b.slow)
  must(b.people.length === 5)
  ;[B.ability, B.keep, B.learn, B.care, B.pace] = b.people.map(guess)
  const [said, of] = nums(b.owned, 2)
  must(said >= 0 && of >= 0); B.owned = { said, of }
  course.topics.forEach((id, i) => { const t = b.topics[id]; if (t) { const [mean, v, rate] = nums(t, 3); must(v > 0); B.topics[i] = { mean, v }; B.topicRate[i] = rate } })
  for (const k of Object.keys(B.sitting) as (keyof Brain['sitting'])[]) B.sitting[k] = num(b.sitting[k])
  B.share = nums(b.share, B.share.length); B.loss = nums(b.loss, B.loss.length); B.miss = nums(b.miss, B.miss.length)
  B.baseLoss = num(b.base); B.jointLoss = num(b.joint); B.jointMiss = num(b.jointMiss)
  must(b.bins.length === B.bins.length); B.bins = b.bins.map((x) => ({ n: num(x.n), p: num(x.p), ok: num(x.ok) }))
  for (const [id, ...r] of b.traces) {
    const i = course.index.get(id)
    if (i === undefined) continue
    const [long, stay, d, k, was, at, n, right, ok, pos, run, q, move, missed, read, by] = r
    must(typeof q === 'string')
    ;[long, stay, d, k, was, at, n, right, ok, pos, run, move, by].forEach(num); must(long > 0 && stay > 0 && k >= 0 && k <= 1)
    const t: Trace = { m: { long, short: stay, d }, k, was, at, n, r: right, ok: ok === 1, pos, run, q, move, missed: missed === null ? undefined : num(missed), read: read === null ? undefined : num(read), by }
    B.traces[i] = t
  }
  B.recent = b.recent.flatMap(([id, again, taught]) => { const unit = course.index.get(id); return unit === undefined ? [] : [{ unit, again: again === 1, taught: taught === 1 }] })
  B.regression.w.set(floats(b.regression, B.regression.w.length)); B.network.p.w.set(floats(b.network, B.network.p.w.length)); B.h = floats(b.h, HIDDEN)
  const rows = b.ys.length
  B.history = cut(floats(b.past, rows * (X_SIZE + Q_SIZE + HIDDEN)), [X_SIZE, Q_SIZE, HIDDEN], rows).map(([x, q, h], i) => ({ x, q, h, y: b.ys[i] === '-' ? -1 : b.ys[i] === '1' ? 1 : 0 }))
  if (b.pending) { const { a, q, p, memory, topic, z, gap, fresh, late } = b.pending; num(a.at); B.pending = { a: { ...a } as Answer, q: floats(q, Q_SIZE), p: num(p), memory: num(memory), topic: num(topic), z, gap: num(gap), fresh, late } }

  C.values.p.w.set(floats(c.values, C.values.p.w.length))
  must(c.effects.length === MOVES.length); C.effects = c.effects.map((e) => { const [mean, v, n] = nums(e, 3); must(v > 0); return { g: { mean, v }, n } })
  C.used = nums(c.used, MOVES.length)
  C.turns = cut(floats(c.turns, c.notes.length * 2 * S_SIZE), [S_SIZE, S_SIZE], c.notes.length).map(([x, next], i) => { const [move, reward, end, open] = c.notes[i]; return { s: x, next, move: num(move), reward: num(reward), end: end === 1, open: [...open].map((o) => o === '1') } })
  if (c.open) C.open = { s: floats(c.open.s, S_SIZE), move: num(c.open.move), reward: num(c.open.reward) }

  for (const k of ['hour', 'place', 'speed', 'change', 'reading'] as const) { must(s.habits[k].length === m.habits[k].length); m.habits[k] = s.habits[k].map(tally) }
  for (const k of Object.keys(m.habits.kind) as (keyof Habits['kind'])[]) m.habits.kind[k] = tally(s.habits.kind[k])
  m.line = s.line.map((p) => { const [at, n, pass, low, high, score] = nums(p, 6); return { at, n, pass, low, high, score } })
}

/** A saved mind, ready to go on. Nothing when it is damaged or was made by other models. */
export const loadMind = (bank: Content, saved: unknown): Mind | null => {
  const s = saved as SavedMind | null
  if (!s || typeof s !== 'object' || s.v !== MIND_VERSION) return null
  const m = newMind(bank)
  try { fill(m, s); return m } catch { return null }
}

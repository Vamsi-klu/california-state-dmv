import { Brain, EXAM_SLIP, EXPERTS } from '../../brain/brain.ts'
import type { Expert, Guess } from '../../brain/brain.ts'
import { MOVES } from '../../brain/coach.ts'
import type { Move } from '../../brain/coach.ts'
import type { Course } from '../../brain/course.ts'
import { evenDraws, likelyRange } from '../../brain/exam.ts'
import type { Habits, Tally } from '../../brain/habits.ts'
import type { Mind, Point } from '../../brain/mind.ts'
import { clamp, logit, sigmoid } from '../../brain/rand.ts'
import { REPORT } from '../../brain/report.ts'
import { EXAM_LEN, EXAM_PASS } from '../../lib/engine.ts'
import type { HabitGroup } from './words.ts'

/* Everything the dashboard says, worked out from the instructor's models. No drawing here, so it can be tested. */

/* ---------- 1. Will I pass? ---------- */

export type Exam = ReturnType<Brain['exam']>

/** The forecast from before today's practice, or from the first answers when today is the first day. */
export const beforeToday = (line: Point[], now: number): { pass: number; first: boolean } | undefined => {
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  const old = line.filter((p) => p.at < midnight)
  const p = old[old.length - 1] ?? line[0]
  return p && p !== line[line.length - 1] ? { pass: p.pass, first: !old.length } : undefined
}
/** Where a new day begins on the progress line. */
export const dayStarts = (line: Point[]): { i: number; at: number }[] =>
  line.flatMap((p, i) => (i === 0 || new Date(p.at).toDateString() !== new Date(line[i - 1].at).toDateString() ? [{ i, at: p.at }] : []))

/** Whether an expected score reaches the pass mark. It goes by the number that is shown, so "29.0" never counts as a miss. */
export const reaches = (score: number): boolean => Math.round(score * 10) / 10 >= EXAM_PASS
/** How many of these tests to expect a pass on: the sum of the chances, as a whole number. */
export const passesToExpect = (tests: { pass: number }[]): number => Math.round(tests.reduce((sum, t) => sum + t.pass, 0))

/* ---------- 2 and 3. Where the points are ---------- */

const tested = new WeakMap<Course, Set<number>>()
const inTests = (c: Course): Set<number> => { let s = tested.get(c); if (!s) { s = new Set(c.tests.flat()); tested.set(c, s) } return s }

/** What the forecast would expect from this learner if they knew everything. A little under 36, because everybody slips now and then. */
export const bestScore = ({ course, brain }: Mind): number => {
  if (!course.tests.some((t) => t.length)) return 0
  const draws = 40, dice = evenDraws(draws, 4 + course.topics.length)[2], sd = Math.sqrt(brain.care.v)
  let sum = 0
  for (let d = 0; d < draws; d++) sum += 1 - Math.min(0.3, EXAM_SLIP * Math.exp(brain.care.mean - brain.care.v / 2 + dice[d] * sd))
  return (EXAM_LEN * sum) / draws
}
/** Points out of 36 that a test on that day would still lose on each thing. Together they are exactly what the expected score is missing. */
export const openPoints = (m: Mind, test: number, score: number): number[] => {
  const { course, brain } = m, counts = inTests(course), gap = course.units.map((u, i) => (counts.has(i) ? u.weight * (1 - brain.know(i, test)) : 0))
  const all = gap.reduce((a, b) => a + b, 0), left = Math.max(0, bestScore(m) - score)
  return gap.map((x) => (all ? (left * x) / all : 0))
}

export interface NextStep { kind: 'fix' | 'refresh' | 'new'; count: number; /** Points on test day that are still open here. */ open: number; /** The topic with most of them. */ topic: number }
/** What would help most: mistakes, things that will have faded by test day, or things not seen yet. */
export const nextSteps = (m: Mind, test: number, score: number, open = openPoints(m, test, score)): NextStep[] => {
  const { course, brain } = m
  const kinds: Record<NextStep['kind'], number[]> = { fix: [], refresh: [], new: [] }
  course.units.forEach((_, i) => {
    const t = brain.traces[i]
    if (open[i] <= 0) return
    if (!t) kinds.new.push(i); else if (!t.ok) kinds.fix.push(i); else if (brain.know(i, test) < 0.85) kinds.refresh.push(i)
  })
  return (Object.keys(kinds) as NextStep['kind'][]).flatMap((kind) => {
    if (!kinds[kind].length) return []
    const by = course.topics.map(() => 0)
    for (const i of kinds[kind]) by[course.units[i].topic] += open[i]
    return [{ kind, count: kinds[kind].length, open: by.reduce((a, b) => a + b, 0), topic: by.indexOf(Math.max(...by)) }]
  }).sort((a, b) => b.open - a.open)
}

export interface TopicRow { topic: number; open: number; seen: number; of: number }
/** Topics by the points still to gain on test day, most first. */
export const topicRows = (m: Mind, test: number, score: number, open = openPoints(m, test, score)): TopicRow[] => {
  const counts = inTests(m.course)
  const rows = m.course.topics.map((_, topic): TopicRow => ({ topic, open: 0, seen: 0, of: 0 }))
  m.course.units.forEach((u, i) => { if (!counts.has(i)) return; const r = rows[u.topic]; r.open += open[i]; r.of++; if (m.brain.traces[i]) r.seen++ })
  return rows.sort((a, b) => b.open - a.open)
}

export interface Fading { unit: number; now: number; later: number; at: number }
/** Things that are known now and will be the biggest loss on test day if they never come back. */
export const fading = ({ course, brain }: Mind, now: number, test: number, most = 3): Fading[] =>
  course.units.flatMap((u, i) => {
    const t = brain.traces[i]
    if (!t) return []
    const f = { unit: i, now: brain.know(i, now), later: brain.know(i, test), at: t.at }
    return f.now >= 0.7 && f.now - f.later >= 0.08 ? [{ f, loss: u.weight * (f.now - f.later) }] : []
  }).sort((a, b) => b.loss - a.loss).slice(0, most).map((x) => x.f)

/* ---------- 5. How you learn ---------- */

/** Answers needed on both sides before a habit is judged. */
export const ENOUGH = 20
/** How many standard errors a difference has to clear. Strict, because many habits and strategies are watched at once and checked after every answer. The ranges on the page use the same number, so a range never says something else than the words beside it. */
const SURE = 2.8

export interface Difference { diff: number; low: number; high: number; n: number }
const none: Tally = { n: 0, ok: 0, p: 0 }
const sum = (xs: Tally[]): Tally => xs.reduce((a, b) => ({ n: a.n + b.n, ok: a.ok + b.ok, p: a.p + b.p }), none)
const spread = (t: Tally) => { const q = clamp(t.p / t.n, 0.02, 0.98); return (q * (1 - q)) / t.n }
/**
 * Right answers in one situation beyond what the difficulty of its questions explains, compared with all other situations of that kind.
 * Comparing with the others cancels out a model that is too hopeful or too careful everywhere.
 */
export const difference = (t: Tally, others: Tally[], z = SURE): Difference | undefined => {
  const rest = sum(others)
  if (!t.n || !rest.n) return undefined
  const diff = (t.ok - t.p) / t.n - (rest.ok - rest.p) / rest.n, half = z * Math.sqrt(spread(t) + spread(rest))
  return { diff, low: diff - half, high: diff + half, n: t.n }
}

export interface Finding extends Difference { group: HabitGroup; bucket: number }
export const GROUPS: HabitGroup[] = ['place', 'hour', 'speed', 'change', 'reading']
export interface HabitReport { found: Finding[]; /** Enough answers, and no clear difference. */ same: HabitGroup[]; early: HabitGroup[] }
export const habitReport = (h: Habits): HabitReport => {
  const out: HabitReport = { found: [], same: [], early: [] }
  for (const group of GROUPS) {
    const rows = h[group].flatMap((t, bucket) => {
      const others = h[group].filter((_, i) => i !== bucket)
      const d = t.n >= ENOUGH && sum(others).n >= ENOUGH ? difference(t, others) : undefined
      return d ? [{ ...d, group, bucket }] : []
    })
    if (!rows.length) { out.early.push(group); continue }
    /* Only the clearest situation of each kind, so one habit is not reported twice from both sides. */
    /* Keeping and changing an answer are two sides of one thing. It is told from the side of changing. */
    const clear = rows.filter((r) => (r.low > 0 || r.high < 0) && (group !== 'change' || r.bucket === 1)).sort((a, b) => Math.abs(b.diff) / (b.high - b.low) - Math.abs(a.diff) / (a.high - a.low))[0]
    if (clear) out.found.push(clear); else out.same.push(group)
  }
  out.found.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
  return out
}

export interface Trait { value: number; low: number; high: number; /** Enough is known to show it. */ known: boolean }
/** What the models expect of anyone at the start. An assumption, not a measured average. */
const starts = new WeakMap<Course, Brain>()
const expected = (c: Course): Brain => { let b = starts.get(c); if (!b) { b = new Brain(c, undefined, true); starts.set(c, b) } return b }
const trait = (g: Guess, start: Guess, f: (x: number) => number): Trait => { const s = 1.96 * Math.sqrt(g.v); return { value: f(g.mean), low: f(g.mean - s), high: f(g.mean + s), known: g.v < start.v * 0.6 } }
/** How long memories last next to what the models expect at the start. Only the direction: the number behind it bends the whole forgetting curve, so it is neither a time nor a share. In days it says nothing either, because by that curve half of what was right once is gone after years. */
export type Lasts = 'longer' | 'shorter' | 'same'
const lasting = (g: Guess): Lasts => { const s = 1.96 * Math.sqrt(g.v); return g.mean - s > 0 ? 'longer' : g.mean + s < 0 ? 'shorter' : 'same' }
/** Time to answer compared with what the models expect at the start, how long memories last, and the chance that one explanation sticks. */
export const traits = (b: Brain): { pace: Trait; keep: { lasts: Lasts; known: boolean }; stick: Trait; /** How often one explanation was expected to stick. */ usual: number } => {
  const start = expected(b.course), usual = start.stick()
  return { pace: trait(b.pace, start.pace, Math.exp), keep: { lasts: lasting(b.keep), known: b.keep.v < start.keep.v * 0.6 }, stick: trait(b.learn, start.learn, (x) => sigmoid(logit(usual) + x)), usual }
}

/* ---------- 6. Strategies ---------- */

export interface StrategyRow { move: Move; used: number; /** The Q-network's value now. */ value: number; /** There is something to use it on. */ open: boolean; effect: Difference; sure: boolean }
export interface Strategies { rows: StrategyRow[]; /** The open strategy with the highest value. */ pick: Move | undefined; layers: Float32Array[] }
/** Looks at the coach without disturbing it: nothing here counts as a turn. */
export const strategies = ({ coach }: Mind, now: number, test: number): Strategies => {
  const offers = coach.offers(now, test)
  const layers = coach.values.run(coach.situation(now, test, offers)), q = layers[layers.length - 1]
  const rows = MOVES.map((move, m): StrategyRow => {
    const { g, n } = coach.effects[m], half = SURE * Math.sqrt(g.v), low = g.mean - half, high = g.mean + half
    return { move, used: coach.used[m], value: q[m], open: !!offers[m], effect: { diff: g.mean, low, high, n }, sure: n >= 8 && (low > 0 || high < 0) }
  })
  return { rows, layers, pick: rows.filter((r) => r.open).sort((a, b) => b.value - a.value)[0]?.move }
}

/* ---------- 7. How well the models know you ---------- */

export interface ModelReport { /** Answers that were predicted. */ n: number; /** How much smaller the error is than a plain guess makes. Below zero is worse. */ joint: number; rows: { model: Expert; share: number; better: number }[] }
/** A plain guess always says the learner's own average so far. The error is the log loss: small when the models were sure and right, large when they were sure and wrong. */
export const modelReport = (b: Brain): ModelReport => {
  const n = b.bins.reduce((s, x) => s + x.n, 0), better = (loss: number) => (n && b.baseLoss > 0 ? 1 - loss / b.baseLoss : 0)
  return { n, joint: better(b.jointLoss), rows: EXPERTS.map((model, k) => ({ model, share: b.share[k], better: better(b.loss[k]) })) }
}

export interface Said { n: number; /** The average chance the models gave. */ said: number; /** The share that was right. */ came: number; low: number; high: number; fits: boolean }
/** When the models say 80%, are 80% of the answers right? One row for each fifth of the scale with enough answers. */
export const saidAndCame = (b: Brain, least = 8): Said[] =>
  b.bins.filter((x) => x.n >= least).map((x) => { const [low, high] = likelyRange(x.ok, x.n, 1.64), said = x.p / x.n; return { n: x.n, said, came: x.ok / x.n, low, high, fits: said >= low && said <= high } })

/** How learners did before release: with this instructor, and with the 20 tests in order, in the same time. Made-up learners, so only a hint. */
export const tryout = () => {
  const by = (name: string) => REPORT.policies.find((p) => p.name === name)?.score, mine = by('the coach, learning live'), tests = by('tests in order')
  return mine === undefined || tests === undefined ? undefined : { learners: REPORT.learners, before: REPORT.before, mine, tests }
}

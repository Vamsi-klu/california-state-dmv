import type { Course } from './course.ts'
import { evenDraws, quickPass } from './exam.ts'
import { KNOWN, blend, firstMemory, recall, reviewMemory } from './memory.ts'
import type { Grade, Memory } from './memory.ts'
import { Tracer, Weights } from './net.ts'
import { clamp, logLoss, logit, seeded, sigmoid } from './rand.ts'

export const DAY = 86_400_000
/** A break this long starts a new sitting. */
export const SITTING_GAP = 20 * 60_000

export const KINDS = ['mc', 'verdict', 'dial', 'order', 'tap', 'wheels', 'pick'] as const
export type Kind = (typeof KINDS)[number]
/** Chance of getting it right without knowing it, and of getting it wrong despite knowing it: a slip, a mix-up, a tired moment. */
export const GUESS: Record<Kind, number> = { mc: 0.36, verdict: 0.5, dial: 0.12, order: 0.2, tap: 0.36, wheels: 0.5, pick: 0.27 }
export const SLIP: Record<Kind, number> = { mc: 0.1, verdict: 0.11, dial: 0.15, order: 0.15, tap: 0.11, wheels: 0.11, pick: 0.1 }
/** Exam-level questions offer mistakes that people really make: a guess is right less often by this much, and a slip happens more often by half of it. */
const TRAP = 0.06
const lucky = (kind: Kind, hard = false): number => GUESS[kind] - (hard ? TRAP : 0)
/** In the real exam people are fresh and careful, which saves them this much. */
const CALM = 0.03
/** Chance of missing something known in the real exam. `care` says how careless someone is, as in `Brain.care`. */
export const examSlip = (care: number): number => clamp(SLIP.mc * Math.exp(care) - CALM, 0.02, 0.3)
/** How well one explanation sticks with most people, on a logit scale: about 8 in 10. */
const STICK = 1.6
/** Each earlier miss of the same thing takes this much off. */
const HARD = 0.5
/**
 * Forecasts are off by more than the known uncertainties explain, and more so after many answers. This is how much wider the likely range is made: [answers, its lower side, its upper side].
 * Learners unlike the made-up ones from training mostly turn out weaker than forecast, so the lower side gets more room. Measured on both groups of made-up learners, see scripts/train.
 */
const DOUBT = [[0, 1, 1], [60, 1.6, 1.25], [130, 2, 1.3], [200, 2.6, 1.4], [300, 3, 1.5], [450, 3.2, 1.6]] as const
const doubt = (n: number, side: 1 | 2): number => {
  const i = DOUBT.findIndex(([from]) => from > n)
  if (i < 0) return DOUBT[DOUBT.length - 1][side]
  const a = DOUBT[i - 1], b = DOUBT[i]
  return a[side] + ((b[side] - a[side]) * (n - a[0])) / (b[0] - a[0])
}
/** How much people differ before anything is known about them, as variances. */
const PRIOR = { ability: 0.8, topic: 0.45, keep: 0.4, learn: 0.4, care: 0.25, pace: 0.25 }
/** When a break is advised. At these values someone who is not tired is sent off in fewer than 1 of 10 sittings of 60 questions. */
const TIRED = { slow: 0.6, usual: 0.2, limit: 4.6 }
/** Seconds between a rule card and its question when nobody measured them. It is about a minute in the plan and nothing in coaching. A small number, because more would give a right answer too much credit. */
const SHOWN = 20
/** Two answers can disagree by this many milliseconds on when the same card was read, because each counts from when it was given. */
const SAME = 30_000
/** Usual time in seconds to answer, apart from reading. */
const THINK: Record<Kind, number> = { mc: 3.2, verdict: 2.6, dial: 5, order: 9, tap: 3.8, wheels: 5, pick: 3.2 }

/** The four models that predict each answer. They compete, and the ones that read this learner best get the most say. */
export const EXPERTS = ['memory', 'skill', 'regression', 'network'] as const
export type Expert = (typeof EXPERTS)[number]

/** Everything measured about one answer. */
export interface Answer {
  /** The moment it was answered. */
  at: number
  /** A fact id, or a rule id from the plan. */
  about: string
  q: string
  kind: Kind
  /** Letters to read before answering. */
  chars: number
  hard?: boolean
  ok: boolean
  /** Time to answer, and time until the first touch. */
  ms?: number
  first?: number
  /** Times the learner changed their mind before locking it in. */
  switches?: number
  /** Time with the app out of sight while the question was open. */
  away?: number
  /** The learner said it was a guess. */
  guessed?: boolean
  /** Time spent on the explanation afterwards. */
  dwell?: number
  /** No explanation followed, as in a test. The answer shows what is known and teaches nothing. */
  silent?: boolean
  /** Local hour, with minutes as a fraction. */
  hour: number
  /** Which strategy picked it. -1 when the learner chose. */
  move?: number
  /** The rule was shown shortly before the question, within half an hour. */
  taught?: boolean
  /** Seconds from reading the rule until the question came on screen, when that was in the same visit. */
  shown?: number
  /** The other rules on the revision card before it. They get no question, so this is how the instructor hears that they were read again. */
  card?: string[]
}

/** What is known about one unit. */
export interface Trace {
  m: Memory
  /** Chance that it was known right after the last answer. */
  k: number
  /** The same before the explanation was read. */
  was: number
  at: number
  n: number
  r: number
  ok: boolean
  /** Count of all answers at that time. */
  pos: number
  /** Right answers in a row, or misses in a row as a negative number. */
  run: number
  /** When it was last missed. */
  missed?: number
  q: string
  move: number
  /** How long the explanation after the last answer was read, in milliseconds. */
  read?: number
  /** How much `k` hangs on explanations sticking with this learner: its slope. A silent test explains nothing, so it adds nothing here. */
  by: number
}
/**
 * One possible state of a unit: it is known with chance `w`, as this memory, last practiced `days` ago. Several of them describe a unit while an answer is taken in.
 * What is missing to 1 is the chance that it is not known. `by` is the slope of `w`, as in a trace.
 */
interface Part { w: number; m: Memory; days: number; by: number }
/** An estimate that knows how unsure it is. */
export interface Guess { mean: number; v: number }

/** What changed with one answer. */
export interface Step {
  units: number[]
  /** Chance of a right answer that each model gave beforehand, and their joint verdict. */
  said: Record<Expert, number>
  p: number
  ok: boolean
  /** Chance that the learner knows it: before, given the answer, and after the explanation. */
  before: number
  given: number
  after: number
  /** Time compared with the learner's own usual pace. Negative is faster. */
  z?: number
  /** Exam points this answer should add on test day. */
  gain: number
}

/** What an exam would look like. The low and high values hold the truth about 8 times out of 10. */
export interface Forecast {
  pass: number; low: number; high: number
  /** Expected right answers out of 36. */
  score: number; scoreLow: number; scoreHigh: number
  /** The same for each of the 20 practice tests. */
  tests: { pass: number; score: number }[]
}

export const Q_SIZE = 27 + 18
export const X_SIZE = 16 + 18
export const HIDDEN = 24
const HEAD = 24
/** Answers kept for replay while learning. */
const KEEP = 240
const WINDOW = 20
/** How fast the learning models follow one learner, and how firmly the trained weights hold them back. Tuned in scripts/train. */
export const LIVE = { regression: 0.003, network: 0.003, pull: 0.05 }

export interface Pending { a: Answer; q: Float32Array; p: number; memory: number; topic: number; z?: number; gap: number; fresh: boolean; /** Older than the newest answer. */ late?: boolean }
export interface Starter { regression: Float32Array; network: Float32Array }

/** Six digits are plenty, and a mind saved as text then comes back exactly as it was. */
const tidy = (x: number): number => Number(x.toPrecision(6))
const nudge = (g: Guess, slope: number, info: number, most = 0.35) => { const v = 1 / (1 / g.v + Math.max(0, info)); g.mean += clamp(v * slope, -most, most); g.v = v }
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
/** Seconds between the rule card and its question. The coach asks right after showing it. */
const seconds = (a: Answer): number => a.shown ?? ((a.move ?? -1) >= 0 ? 0 : SHOWN)
/** What the learning models take from an answer: 1 for right, 0 for wrong, and -1 for one that says little, because the rule was shown first or newer answers are already in. */
export const label = ({ a, late }: Pick<Pending, 'a' | 'late'>): number => (a.taught || late ? -1 : a.ok ? 1 : 0)

export class Brain {
  readonly course: Course
  /* Statistics about the learner. */
  traces: (Trace | undefined)[]
  ability: Guess = { mean: 0, v: PRIOR.ability }
  topics: Guess[]
  /** How well memories hold compared with most people, as a logarithm. Above zero is better. */
  keep: Guess = { mean: 0, v: PRIOR.keep }
  /** How well one explanation sticks, on a logit scale. */
  learn: Guess = { mean: 0, v: PRIOR.learn }
  /** How often the learner misses things they know, compared with most people, as a logarithm. */
  care: Guess = { mean: 0, v: PRIOR.care }
  /** How slowly the learner answers compared with the average, as a logarithm. */
  pace: Guess = { mean: 0, v: PRIOR.pace }
  /** How often the learner said that a right answer was a guess, and how often it probably was one. */
  owned = { said: 0, of: 0 }
  /** When the learner started. 0 until the first answer. */
  born = 0
  n = 0
  right = 0
  fast = 0.65
  slow = 0.65
  topicRate: number[]
  sitting = { start: 0, last: 0, n: 0, right: 0, z: 0, dip: 0, run: 0, slump: 0 }
  /* The competition between models. */
  share: number[]
  loss: number[]
  miss: number[]
  baseLoss = 0
  jointLoss = 0
  jointMiss = 0
  bins: { n: number; p: number; ok: number }[]
  /* The learning models. */
  regression: Weights
  network: Tracer
  private anchor: { regression: Float32Array; network: Float32Array }
  h: Float32Array
  /** What was asked last, newest first, at most 12. `again`: it had come up in the same sitting before. `taught`: the rule was shown first. */
  recent: { unit: number; again: boolean; taught: boolean }[] = []
  /** `y` comes from `label`. */
  history: { x: Float32Array; q: Float32Array; y: number; h: Float32Array }[] = []
  /** Skips the two learning models. Used when simulating thousands of learners. */
  lite: boolean
  private undo?: { units: number[]; traces: (Trace | undefined)[]; stats: string; answer: Answer }
  /** The latest answer, until the learning models have taken it in. */
  pending?: Pending

  constructor(course: Course, starter?: Starter, lite = false) {
    this.course = course
    this.lite = lite
    this.traces = course.units.map(() => undefined)
    this.topics = course.topics.map(() => ({ mean: 0, v: PRIOR.topic }))
    this.topicRate = course.topics.map(() => 0.65)
    this.share = lite ? [0.6, 0.4, 0, 0] : [0.25, 0.15, 0.25, 0.35]
    this.loss = EXPERTS.map(() => 0)
    this.miss = EXPERTS.map(() => 0)
    this.bins = Array.from({ length: 5 }, () => ({ n: 0, p: 0, ok: 0 }))
    this.regression = new Weights(lite ? 0 : Q_SIZE)
    this.network = new Tracer(lite ? 0 : X_SIZE, lite ? 0 : Q_SIZE, lite ? 0 : HIDDEN, lite ? 0 : HEAD, lite || starter ? undefined : seeded(11))
    if (!lite) {
      if (starter) { this.regression.w.set(starter.regression); this.network.p.w.set(starter.network) }
      else { this.regression.w[0] = 3; this.network.p.w[this.network.p.w.length - Q_SIZE] = 3 }
    }
    this.anchor = { regression: this.regression.w.slice(), network: this.network.p.w.slice() }
    this.h = this.network.start()
  }

  /* ---------- What the learner knows ---------- */

  private z(i: number): number { const u = this.course.units[i]; return this.ability.mean + this.topics[u.topic].mean - (u.number ? 0.7 : 0) }
  days(ms: number): number { return Math.max(0, ms) / DAY }
  /** Chance that a memory is still there after `days`, for this learner. The usual curve is raised to a personal power. */
  holds(m: Memory, days: number): number { return days <= 0 ? 1 : recall(m, days) ** Math.exp(-this.keep.mean) }
  /** Days since the first answer. */
  age(at: number): number { return this.born ? this.days(at - this.born) : 0 }
  /** Chance that something was known from before, for a unit that was never asked. */
  old(i: number): number { return sigmoid(this.z(i)) }
  /** Chance that the learner knows a unit at a given time. What was known from before fades slowly too, asked or not. */
  know(i: number, at: number): number { const t = this.traces[i]; return t ? t.k * this.holds(t.m, this.days(at - t.at)) : this.old(i) * this.holds(KNOWN, this.age(at)) }
  /** Chance that this learner misses something they know. */
  slips(kind: Kind, hard = false): number { return Math.min(0.35, (SLIP[kind] + (hard ? TRAP / 2 : 0)) * Math.exp(this.care.mean)) }
  /** Chance of a right answer when it is known with chance `k`. */
  private odds(k: number, kind: Kind, hard: boolean): number { const g = lucky(kind, hard); return g + (1 - this.slips(kind, hard) - g) * k }
  /** Chance of a right answer that follows from knowing or not knowing. */
  chance(i: number, at: number, kind: Kind = 'mc', hard = false): number { return this.odds(this.know(i, at), kind, hard) }
  private skill(i: number, kind: Kind, hard: boolean): number { const t = this.traces[i]; return this.odds(sigmoid(this.z(i) + (t ? 1.15 + 0.8 * Math.log1p(t.r) - Math.log1p(t.n - t.r) + (t.ok ? 0.3 : 0) : 0)), kind, hard) }
  /** How well an explanation should stick with this learner. Less when it was hardly read, and less for something missed again and again. */
  stick(dwell?: number, misses = 0): number { return sigmoid(STICK + this.learn.mean - HARD * Math.min(misses, 4)) * (dwell !== undefined && dwell < 1400 ? 0.7 : 1) }

  /** The same with its slope, by how well explanations stick with this learner. */
  private sticks(dwell: number | undefined, misses: number): [chance: number, slope: number] { const s = this.stick(dwell, misses), whole = this.stick(undefined, misses); return [s, s * (1 - whole)] }

  /** Chance of a right answer when the rule was read `gap` seconds before. */
  shown(i: number, at: number, kind: Kind = 'mc', gap = 0, hard = false): number { return this.odds(this.comes(this.card(i, at, gap))[0], kind, hard) }

  /** Usual time for this learner to answer such a question, in seconds. */
  seconds(kind: Kind, chars: number): number { return (THINK[kind] + chars * 0.045) * Math.exp(this.pace.mean) }

  /* ---------- What practice leaves behind ---------- */

  /** A unit before anything new happens. */
  private start(i: number, at: number): Part { const t = this.traces[i]; return t ? { w: t.k, m: t.m, days: this.days(at - t.at), by: t.by } : { w: this.old(i), m: KNOWN, days: this.age(at), by: 0 } }
  /** Chance that it comes to mind after `later` more days, with its slope. */
  private comes(parts: Part[], later = 0): [chance: number, slope: number] {
    let p = 0, by = 0
    for (const x of parts) { const here = this.holds(x.m, x.days + later); p += x.w * here; by += x.by * here }
    return [p, by]
  }
  /**
   * One moment of practice: a rule card, or a question with its explanation. `now` is the chance that it came to mind, with its slope.
   * What came to mind gets stronger. Of the rest, `stick` sinks in: what was only out of reach is back, though weaker, and what is new begins to fade.
   * An answer about a rule is about one of its facts, and `share` is the chance that it was this one. A card covers all of them.
   */
  private practice(parts: Part[], [now, nowBy]: [number, number], grade: Grade, [stick, stickBy]: [number, number], share = 1): Part[] {
    const [c, slope] = this.comes(parts), was = clamp(c, 0.004, 0.996), up = now / was, down = (1 - now) / (1 - was)
    const upBy = (nowBy - up * slope) / was, downBy = (down * slope - nowBy) / (1 - was), sinks = share * stick, sinksBy = share * stickBy
    const out: Part[] = []
    let known = 0, knownBy = 0
    for (const { w, m, days, by } of parts) {
      const here = this.holds(m, days), strong = reviewMemory(m, days, grade)
      const came = w * here * up, cameBy = here * (by * up + w * upBy), gone = w * (1 - here) * down, goneBy = (1 - here) * (by * down + w * downBy)
      known += w; knownBy += by
      /* A slow right answer strengthens the memory less, but it does not make the question harder than it was. */
      out.push({ w: share * came, m: { ...strong, d: Math.min(strong.d, m.d) }, days: 0, by: share * cameBy })
      out.push({ w: sinks * gone, m: reviewMemory(m, days, 1), days: 0, by: sinks * goneBy + sinksBy * gone })
      out.push({ w: (1 - share) * came + (1 - sinks) * gone, m, days, by: (1 - share) * cameBy + (1 - sinks) * goneBy - sinksBy * gone })
    }
    const none = 1 - known
    out.push({ w: sinks * none * down, m: firstMemory(1), days: 0, by: sinksBy * none * down + sinks * (none * downBy - knownBy * down) })
    return out.filter((x) => x.w > 1e-6)
  }
  /** A unit when its question comes up, after its rule card was read `gap` seconds before. New things fade fast, so minutes already count. */
  private card(i: number, at: number, gap: number): Part[] {
    const t = this.traces[i]
    /* A question since then, or the revision card itself, has counted that reading already. */
    if (gap && t && t.at > at - gap * 1000 - SAME) return [this.start(i, at)]
    const days = Math.min(this.days(gap * 1000), t ? this.days(at - t.at) : Infinity), before = [this.start(i, at - days * DAY)]
    return this.practice(before, this.comes(before), 3, this.sticks(undefined, t ? t.n - t.r : 0)).map((x) => ({ ...x, days: x.days + days }))
  }
  /** A rule was read again on a revision card and gets no question. That is practice for everything in it that came up before. What never did stays new. */
  private reread(rule: string, at: number, test: number) {
    const left = this.days(test - at)
    for (const i of this.unitsOf(rule)) {
      const t = this.traces[i]
      /* Something practiced later than this, on another device for example, has the last word. */
      if (!t || at <= t.at) continue
      const before = this.start(i, at), came = this.comes([before])
      const { k, m, by } = this.merge(this.practice([before], came, 3, this.sticks(undefined, t.n - t.r)), left, before.w * this.holds(before.m, before.days + left))
      /* From here on, what is remembered says nothing about the strategy that asked last. */
      this.traces[i] = { ...t, m: { long: tidy(m.long), short: tidy(m.short), d: tidy(m.d) }, k: tidy(k), was: tidy(came[0]), at, by: tidy(by), move: -1 }
    }
  }
  /** One chance and one memory that stand for all parts. They are right on test day, in `left` days. The chance on that day will not be below `least`. */
  private merge(parts: Part[], left: number, least: number): Pick<Trace, 'k' | 'm' | 'by'> {
    const holds = (m: Memory, days: number) => this.holds(m, days), weak = firstMemory(1), low = holds(weak, left)
    const [c, slope] = this.comes(parts, left), goal = Math.max(least, c)
    let k = clamp(this.comes(parts)[0], 0.01, 0.995), strong = weak, top = low
    for (const x of parts) if (!x.days) { const h = holds(x.m, left); if (h > top) { top = h; strong = x.m } }
    /* Never less than the goal, also when the strongest memory alone is not enough. */
    if (goal >= k * top) k = Math.min(0.995, goal / top)
    const m = goal >= k * top ? strong : blend(strong, weak, top - low > 1e-4 ? clamp((goal / k - low) / (top - low), 0, 1) : 0.5, left, holds)
    return { k, m, by: slope / Math.max(0.05, holds(m, left)) }
  }

  /* ---------- What the models see ---------- */

  /** Facts about a question right before it is answered. */
  view(i: number, at: number, kind: Kind, hard: boolean, hour: number): Float32Array {
    const q = new Float32Array(Q_SIZE)
    const u = this.course.units[i], t = this.traces[i], s = this.sitting
    const n = at - s.last > SITTING_GAP ? 0 : s.n
    q[0] = logit(this.chance(i, at, kind, hard)) / 3
    q[1] = logit(this.skill(i, kind, hard)) / 3
    q[2] = this.know(i, at)
    if (t) {
      const gap = Math.max(0, at - t.at)
      q[3] = 1; q[4] = t.ok ? 1 : -1; q[5] = Math.log1p(gap / DAY) / 2; q[6] = Math.log1p(gap / 60_000) / 8; q[7] = Math.min(t.n, 6) / 6; q[8] = (t.r + 1) / (t.n + 2)
    }
    q[9] = this.topicRate[u.topic]; q[10] = this.fast; q[11] = this.slow
    q[12] = clamp(s.z, -2, 2) / 2; q[13] = Math.log1p(n) / 4; q[14] = Math.min(s.dip, 6) / 6
    q[15] = hard ? 1 : 0
    q[16] = u.alike.some((j) => this.traces[j]?.ok === false) ? 1 : 0
    q[17 + KINDS.indexOf(kind)] = 1
    q[24] = Math.sin((hour / 12) * Math.PI); q[25] = Math.cos((hour / 12) * Math.PI); q[26] = 1
    q[27 + u.topic] = 1
    return q
  }
  private regress(q: Float32Array): number { const w = this.regression.w; let s = 0; for (let j = 0; j < Q_SIZE; j++) s += w[j] * q[j]; return sigmoid(s) }

  /** Every model's chance of a right answer, and the joint verdict. For a rule, `i` has all its facts and `q` their average view. */
  predict(i: number | number[], at: number, kind: Kind, hard = false, hour = 12, q = this.view([i].flat()[0], at, kind, hard, hour)): { said: Record<Expert, number>; p: number } {
    const all = [i].flat(), said = { memory: mean(all.map((j) => this.chance(j, at, kind, hard))), skill: mean(all.map((j) => this.skill(j, kind, hard))), regression: this.lite ? 0.5 : this.regress(q), network: this.lite ? 0.5 : sigmoid(this.network.judge(this.h, q)) }
    return { said, p: clamp(EXPERTS.reduce((s, e, k) => s + this.share[k] * said[e], 0), 0.01, 0.99) }
  }

  /* ---------- Learning from an answer ---------- */

  unitsOf(about: string): number[] { const i = this.course.index.get(about); return i !== undefined ? [i] : this.course.rules.get(about) ?? [] }

  /**
   * Nothing was answered after now. When the clock of a device ran ahead, what it dated in the future counts as answered now.
   * Otherwise it would stay locked, and newer answers would look old, until that date.
   */
  clock(now: number) {
    const s = this.sitting
    if (s.last <= now) return
    this.traces.forEach((t, i) => { if (t && t.at > now) this.traces[i] = { ...t, at: now, missed: t.missed === undefined ? undefined : Math.min(t.missed, now) } })
    s.last = now; s.start = Math.min(s.start, now); this.born = Math.min(this.born, now)
  }

  /**
   * Takes in one answer and updates every model. `test` is when the real exam is.
   * With `learn` off, the answer was given just now, and the regression and the network wait for `train()`: a screen can show the result first and do the heavy part when it is idle.
   * `now` is only needed for answers that come from elsewhere, to notice dates in the future.
   */
  observe(a: Answer, test: number, { learn = true, now = learn ? Infinity : a.at }: { learn?: boolean; now?: number } = {}): Step | null {
    const units = this.unitsOf(a.about)
    if (!units.length) return null
    this.train()
    this.clock(now)
    if (a.at > now) a = { ...a, at: now }
    /* It can also be older than the newest answer, when it comes from a device that was offline. Then it says nothing about the sitting that is going on. */
    const last = this.sitting.last, late = a.at < last, gap = last ? Math.max(0, a.at - last) : 0, fresh = !this.traces[units[0]]
    if (!this.born || (late && a.at < this.born && this.born - a.at < 90 * DAY)) this.born = a.at
    if (a.at - last > SITTING_GAP) this.sitting = { start: a.at, last: a.at, n: 0, right: 0, z: 0, dip: 0, run: 0, slump: 0 }

    for (const rule of a.card ?? []) this.reread(rule, a.at - seconds(a) * 1000, test)

    /* 1. Every model commits to a prediction before the answer counts. A question about a rule is about one of its facts, so the average counts. */
    const views = units.map((i) => this.view(i, a.at, a.kind, !!a.hard, a.hour)), q = views.length > 1 ? views[0].map((_, j) => mean(views.map((v) => v[j]))) : views[0]
    const guess = this.predict(units, a.at, a.kind, a.hard, a.hour, q)
    const { said } = guess
    /* After reading the rule, the models' view of the learner from before it no longer counts. */
    const p = a.taught ? mean(units.map((i) => this.shown(i, a.at, a.kind, seconds(a), a.hard))) : guess.p
    if (!a.taught && !late) this.compete(said, p, a.ok)

    /* 2. The statistics. */
    if (!late) this.recent = [{ unit: units[0], again: (this.traces[units[0]]?.at ?? -1) >= this.sitting.start, taught: !!a.taught }, ...this.recent].slice(0, 12)
    this.undo = { units, traces: units.map((i) => this.traces[i]), stats: this.statistics(), answer: a }
    const step = { units, said, p, ok: a.ok, ...this.absorb(units, a, test) }
    if (!late) this.pulse(a, p, step.z)
    this.n++
    if (a.ok) this.right++
    const topic = this.course.units[units[0]].topic
    this.topicRate[topic] += 0.15 * ((a.ok ? 1 : 0) - this.topicRate[topic])
    this.sitting.last = Math.max(last, a.at)

    /* 3. The learning models. */
    this.pending = { a, q, p, memory: said.memory, topic, z: step.z, gap, fresh, late }
    if (learn) this.train()
    return step
  }

  /** Corrects the last answer once more is known: that it was a guess, or how long the explanation was read. Best before `train()`, so the network hears it too. */
  amend(more: Pick<Answer, 'guessed' | 'dwell'>, test: number): Omit<Step, 'said' | 'p' | 'ok' | 'units'> | null {
    const u = this.undo
    if (!u) return null
    u.units.forEach((i, k) => { this.traces[i] = u.traces[k] })
    this.restore(u.stats)
    u.answer = { ...u.answer, ...more }
    if (this.pending) this.pending.a = u.answer
    this.n--
    const out = this.absorb(u.units, u.answer, test)
    this.n++
    return out
  }

  /** Lets the regression and the network learn from the latest answer. */
  train() {
    const w = this.pending
    if (!w || this.lite) return
    this.pending = undefined
    const x = this.memo(w)
    this.history.push({ x, q: w.q, y: label(w), h: this.h })
    if (this.history.length > KEEP) this.history.shift()
    this.lessons()
    this.h = this.network.read(this.h, x)
  }
  private statistics(): string { return JSON.stringify([this.ability, this.topics, this.keep, this.learn, this.care, this.pace, this.owned]) }
  private restore(s: string) { [this.ability, this.topics, this.keep, this.learn, this.care, this.pace, this.owned] = JSON.parse(s) }

  /** Bayes' rule, for every unit the answer says something about. */
  private absorb(units: number[], a: Answer, test: number) {
    const share = 1 / units.length
    /* Answers that took a normal amount of time say how fast this learner is. */
    const usual = Math.log(1000 * (THINK[a.kind] + a.chars * 0.045))
    const timed = a.ms !== undefined && a.ms > 250 && a.ms < 90_000 && !a.away
    const z = timed ? clamp((Math.log(a.ms!) - usual - this.pace.mean) / 0.5, -3, 3) : undefined
    if (z !== undefined && !a.taught) { const gain = this.pace.v / (this.pace.v + 0.25); this.pace.mean += gain * z * 0.5; this.pace.v = Math.max(0.004, this.pace.v * (1 - gain)) }

    /* On a drive people can say that a right answer was a guess. From someone who often does, a right answer without it counts for more. */
    const owns = a.ok && !a.taught && !a.silent && (a.move ?? -1) >= 0, honest = Math.min(0.8, (this.owned.said + 0.5) / (this.owned.of + 5))

    const left = this.days(test - a.at)
    const parts = units.map((i) => {
      const u = this.course.units[i], t = this.traces[i], misses = t ? t.n - t.r : 0
      /* A newer answer about the same thing is already in, from another device. It has the last word, and this one is only counted. */
      if (t && a.at < t.at) {
        this.traces[i] = { ...t, n: t.n + 1, r: t.r + (a.ok ? 1 : 0), missed: a.ok ? t.missed : Math.max(t.missed ?? 0, a.at) }
        return { before: t.k, given: t.k, after: t.k, gain: 0 }
      }
      const start = this.start(i, a.at), there = this.holds(start.m, start.days), later = this.holds(start.m, start.days + left)
      /* A rule card read shortly before was practice of its own, and it covered every fact of the rule. */
      const seen = a.taught ? this.card(i, a.at, seconds(a)) : [start]
      const [c, slope] = this.comes(seen), prior = clamp(c, 0.004, 0.996)
      const g = lucky(a.kind, a.hard), slip = this.slips(a.kind, a.hard)
      /* How much better the answer fits "knows it" than "does not". Being right fast and at once is stronger evidence than being right slowly. */
      let odds = a.ok ? (1 - slip) / g : slip / (1 - g)
      if (z !== undefined && a.ok) odds *= z < -1.9 ? 0.6 : clamp(Math.exp(-0.45 * z), 0.6, 1.6)
      if (a.switches && a.ok) odds *= Math.max(0.5, 0.8 ** a.switches)
      if (a.ok && (a.away ?? 0) > 3000) odds *= 0.55
      if (a.ok && a.guessed) odds *= 0.12; else if (owns) odds /= 1 - honest
      const post = sigmoid(logit(prior) + share * Math.log(Math.max(0.01, odds)))
      if (owns) { this.owned.said += a.guessed ? share : 0; this.owned.of += share * (a.guessed ? 1 : 1 - post) }
      const quick = z !== undefined && z < -0.5 && !a.switches
      const slowly = (z !== undefined && z > 1.1) || (a.switches ?? 0) > 1

      /* What the answer says about the person. A card just before it hides most of what was known from before, and minutes later nobody can tell yet how well it stuck. */
      const clear = a.taught ? 1 - this.stick(undefined, misses) : 1
      this.adjust(u.topic, a, prior, post, g, slip, share, {
        level: t ? 0 : start.w * (1 - start.w) * there * clear, keep: t && start.days > 0.01 ? -start.w * there * Math.log(there) * clear : 0, learn: a.taught ? 0 : slope,
      })

      /* The answer and its explanation are practice too. A right answer never leaves anyone worse off on test day than not being asked. */
      const after = this.practice(seen, [post, (slope * post * (1 - post)) / (prior * (1 - prior))], slowly ? 2 : quick ? 4 : 3, a.silent ? [0, 0] : this.sticks(a.dwell, misses), share)
      const { k, m, by } = this.merge(after, left, a.ok && odds >= 1 ? start.w * later : 0)
      /* It may not have come to mind just now and still be known. */
      const down = (1 - post) / (1 - prior), given = post + seen.reduce((s, x) => { const h = this.holds(x.m, x.days); return s + x.w * (1 - h) * h * down }, 0)
      /* What the answer added: the chance on test day with it, minus the chance if it had not been asked. */
      const known = a.taught ? start.w : start.w * ((there * post) / prior + (1 - there) * down), more = k * this.holds(m, left) - known * later
      const gain = u.weight * (1 - SLIP.mc - GUESS.mc) * (a.ok ? Math.max(0, more) : more)
      this.traces[i] = {
        m: { long: tidy(m.long), short: tidy(m.short), d: tidy(m.d) }, k: tidy(k), was: tidy(given), at: a.at, n: (t?.n ?? 0) + 1, r: (t?.r ?? 0) + (a.ok ? 1 : 0), ok: a.ok, pos: this.n,
        run: a.ok ? Math.max(0, t?.run ?? 0) + 1 : Math.min(0, t?.run ?? 0) - 1, missed: a.ok ? t?.missed : a.at, q: a.q, move: a.move ?? -1, read: a.dwell, by: tidy(by),
      }
      return { before: start.w * there, given, after: k, gain }
    })
    return { before: mean(parts.map((x) => x.before)), given: mean(parts.map((x) => x.given)), after: mean(parts.map((x) => x.after)), gain: parts.reduce((s, x) => s + x.gain, 0), z }
  }

  /**
   * Moves the estimates about the person: ability, topic strength, how long memories last and how well explanations stick.
   * Each takes one step uphill on the likelihood of this answer, sized by how much the answer can say about it. `slopes` says how much the chance of knowing it moves with each.
   */
  private adjust(topic: number, a: Answer, prior: number, post: number, g: number, slip: number, share: number, slopes: { level: number; keep: number; learn: number }) {
    const span = 1 - slip - g, p = g + span * prior, lean = (post - prior) / (prior * (1 - prior))
    const learn = (x: Guess, d: number, most: number) => { if (d) nudge(x, lean * d, ((span * d) ** 2 / (p * (1 - p))) * share, most) }
    /* A guess that was right says nothing about how careful someone is. */
    if (!(a.ok && (a.guessed || (a.away ?? 0) > 3000))) { const s = prior * slip; nudge(this.care, (a.ok ? -s / p : s / (1 - p)) * share, (s ** 2 / (p * (1 - p))) * share, 0.15) }
    learn(this.ability, slopes.level, 0.35); learn(this.topics[topic], slopes.level, 0.35)
    learn(this.keep, slopes.keep, 0.2); learn(this.learn, slopes.learn, 0.15)
  }

  /** Models that saw it coming gain influence. A small share stays with each, so a model can make a comeback. */
  private compete(said: Record<Expert, number>, p: number, ok: boolean) {
    const rate = (this.right + 13) / (this.n + 20)
    this.baseLoss += logLoss(rate, ok)
    this.jointLoss += logLoss(p, ok)
    if (p >= 0.5 !== ok) this.jointMiss++
    const b = this.bins[Math.min(4, Math.floor(p * 5))]
    b.n++; b.p += p; b.ok += ok ? 1 : 0
    const active = EXPERTS.map((_, k) => this.share[k] > 0)
    const fit = EXPERTS.map((e, k) => { const x = clamp(said[e], 0.02, 0.98); this.loss[k] += logLoss(x, ok); if (x >= 0.5 !== ok) this.miss[k]++; return this.share[k] * Math.sqrt(ok ? x : 1 - x) })
    const total = fit.reduce((s, x) => s + x, 0), many = active.filter(Boolean).length
    this.share = fit.map((x, k) => (active[k] ? 0.985 * (x / total) + 0.015 / many : 0))
  }

  /** Short-term signs: rhythm, streaks, and whether focus is slipping. */
  private pulse(a: Answer, p: number, z?: number) {
    const s = this.sitting, y = a.ok ? 1 : 0
    this.fast += 0.25 * (y - this.fast); this.slow += 0.05 * (y - this.slow)
    if (z !== undefined) s.z += 0.25 * (z - s.z)
    /* A CUSUM change detector. It adds up unexpected misses and slowness, because together they tell far more than either alone, and forgets what is within the usual. */
    s.dip = clamp(s.dip + (p - y) + TIRED.slow * clamp(z ?? 0, -2, 2) - TIRED.usual, 0, 8)
    s.n++; s.right += y
    s.run = a.ok ? s.run + 1 : 0
    s.slump = a.ok ? 0 : s.slump + 1
  }
  /** Answers are clearly worse and slower than this learner's own normal. */
  get tired(): boolean { return this.sitting.n >= 12 && this.sitting.dip > TIRED.limit }

  /** The answer in the form the network reads. */
  memo({ a, p, memory, topic, z, gap, fresh }: Pending): Float32Array {
    const x = new Float32Array(X_SIZE)
    x[0] = a.ok ? 1 : -1; x[1] = (a.ok ? 1 : 0) - p; x[2] = clamp(z ?? 0, -3, 3) / 3; x[3] = a.switches ? 1 : 0; x[4] = a.guessed ? 1 : 0
    x[5] = Math.log1p(Math.max(0, gap) / 1000) / 12; x[6] = fresh ? 1 : 0; x[7] = memory
    x[8 + KINDS.indexOf(a.kind)] = 1
    x[15] = a.taught ? 1 : 0
    x[16 + topic] = 1
    return x
  }

  /** One lesson for the regression, two for the network: the last stretch of answers and an older one. */
  private lessons() {
    const { history: H, regression: R, network: N, anchor } = this
    const last = H[H.length - 1]
    if (last.y >= 0) {
      const e = this.regress(last.q) - last.y
      for (let j = 0; j < Q_SIZE; j++) R.g[j] = e * last.q[j]
      R.nudge(LIVE.regression, anchor.regression, LIVE.pull)
    }
    const lesson = (from: number) => { const part = H.slice(from, from + WINDOW); N.learn(part[0].h, part.map((s) => s.x), part.map((s) => s.q), part.map((s) => s.y)) }
    lesson(Math.max(0, H.length - WINDOW))
    /* The choice depends only on the count, so a mind that was saved in between goes on the same way. */
    if (H.length > 2 * WINDOW) lesson(Math.floor(seeded(this.n * 7919)() * (H.length - WINDOW)))
    N.p.nudge(LIVE.network, anchor.network, LIVE.pull)
  }

  /* ---------- The exam ---------- */

  /**
   * What a test like the 20 practice tests would look like at a given time: chance to pass, a likely range for that chance (8 times out of 10 the truth is inside),
   * and the expected score. It adds up many believable versions of this learner, because everything known about them is an estimate.
   */
  exam(at: number, need: number, draws = 40): Forecast {
    const { units, tests } = this.course
    const g = GUESS.mc
    const rows = tests.filter((t) => t.length)
    const all = rows.map((t) => ({ pass: 0, score: 0, need: Math.ceil((need / 36) * t.length) }))
    /* Is it still there, and how much would that change if memories held better? */
    const old = this.holds(KNOWN, this.age(at)), there = units.map((_, i) => { const t = this.traces[i]; return t ? this.holds(t.m, this.days(at - t.at)) : old })
    const more = there.map((x) => -x * Math.log(x))
    const r = seeded(3), dice = evenDraws(draws, 4 + this.topics.length)
    const topics = this.topics.map(() => 0), odds = new Float64Array(units.length), real = new Float64Array(units.length)
    const versions: { mark: number; rows: [mean: number, spread: number][] }[] = []
    for (let d = 0; d < draws; d++) {
      /* The same dice every time, so the forecast moves only when the learner does. */
      const [person, keep, care, learn] = [this.ability, this.keep, this.care, this.learn].map((x, k) => dice[k][d] * Math.sqrt(x.v))
      const span = 1 - g - examSlip(this.care.mean - this.care.v / 2 + care)
      this.topics.forEach((t, k) => { topics[k] = person + dice[4 + k][d] * Math.sqrt(t.v) })
      units.forEach((u, i) => {
        const t = this.traces[i], luck = r()
        const k = t ? clamp(t.k + learn * t.by, 0, 1) : sigmoid(this.z(i) + topics[u.topic]), stays = clamp(there[i] + keep * more[i], 0, 1)
        odds[i] = g + span * k * stays
        real[i] = luck < k ? g + span * stays : g
      })
      const one: [number, number][] = []
      rows.forEach((t, x) => {
        let m = 0, v = 0, rm = 0, rv = 0
        for (const i of t) { m += odds[i]; v += odds[i] * (1 - odds[i]); rm += real[i]; rv += real[i] * (1 - real[i]) }
        all[x].pass += quickPass(m, v, all[x].need) / draws; all[x].score += (m * 36) / t.length / draws
        one.push([rm, rv])
      })
      versions.push({ mark: one.reduce((s, [m], x) => s + (m * 36) / rows[x].length, 0) / rows.length, rows: one })
    }
    const pass = mean(all.map((x) => x.pass)), score = mean(all.map((x) => x.score)), centre = mean(versions.map((v) => v.mark))
    const lower = doubt(this.n, 1), upper = doubt(this.n, 2), wide = (mark: number) => (mark < centre ? lower : upper)
    const marks = versions.map((v) => centre + (v.mark - centre) * wide(v.mark)).sort((a, b) => a - b)
    const chances = versions.map((v) => { const shift = ((v.mark - centre) * (wide(v.mark) - 1)) / 36; return mean(v.rows.map(([m, s], x) => quickPass(m + shift * rows[x].length, s, all[x].need))) }).sort((a, b) => a - b)
    /* The value that a share `p` of the versions stays below. */
    const below = (xs: number[], p: number) => { const x = clamp(p * draws - 0.5, 0, draws - 1), i = Math.floor(x); return xs[i] + (x - i) * ((xs[i + 1] ?? xs[i]) - xs[i]) }
    return {
      pass, low: Math.min(pass, below(chances, 0.1)), high: Math.max(pass, below(chances, 0.9)), score, scoreLow: Math.min(score, below(marks, 0.1)), scoreHigh: Math.max(score, below(marks, 0.9)),
      tests: all.map((x) => ({ pass: x.pass, score: x.score })),
    }
  }
}

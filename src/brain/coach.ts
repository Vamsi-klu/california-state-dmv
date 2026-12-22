import type { Brain, Guess, Step } from './brain.ts'
import { DAY } from './brain.ts'
import { GUESS, SITTING_GAP, SLIP } from './brain.ts'
import { KNOWN, firstMemory, reviewMemory } from './memory.ts'
import type { Memory } from './memory.ts'
import { Values } from './net.ts'
import { clamp, normal, seeded } from './rand.ts'
import type { Rand } from './rand.ts'

/** What the instructor can do next. Each one is a study strategy with research behind it, so even a trial run is good practice. */
export const MOVES = ['repair', 'refresh', 'fresh', 'teach', 'weak', 'alike', 'easy', 'mixed'] as const
export type Move = (typeof MOVES)[number]

/** The best question for one strategy right now. */
export interface Offer { unit: number; /** Exam points it should add by test day. */ gain: number; /** Chance of a right answer. */ p: number }
export interface Decision {
  move: number
  unit: number
  offers: (Offer | null)[]
  /** Long-run value of each strategy, as the network sees it now. */
  values: number[]
  /** A deliberate try of something else, to keep learning what works. */
  trial: boolean
  s: Float32Array
}
interface Turn { s: Float32Array; move: number; reward: number; next: Float32Array; open: boolean[]; end: boolean }

/** Numbers that describe the learner, before the three for each strategy. */
const ABOUT = 19
export const S_SIZE = ABOUT + 3 * MOVES.length
export const Q_LAYERS = [S_SIZE, 48, 32, MOVES.length]
const MINUTE = 60_000
/*
 * When something may come up again. These are fixed rules around the strategies and the network:
 * whatever values they give, the same few questions cannot go round in circles.
 */
/** Other questions in between after a miss: the first, the second in a row, and so on. */
const AFTER_MISS = [5, 8, 12]
/** One more check after a miss was put right in the same sitting. */
const RECHECK = 12
/** In between after a right answer, by how many right in a row: questions and minutes in the same sitting, or hours when it was in an earlier one. */
const AFTER_RIGHT = { questions: [25, 50, 100, 200], minutes: [10, 30, 90, 240], hours: [3, 18, 40, 70] }
/** Most look-alikes from one group in 10 questions, most from one topic in a row, and how many questions a repeat from this sitting needs around it. */
const GROUP = 3, TOPIC = 4, REPEAT = 4
/** The rule is shown first at most once in this many questions. Being asked first is what makes it practice, and it shows what is known. */
const TEACH = 3
/** How many steps the rules can be relaxed when they leave nothing to ask. */
const STEPS = 5
/**
 * Learning live from one learner: turns per lesson, how fast, how firmly the trained weights hold it back, and how often something else is tried: at first, and always.
 * It has to be gentle. Live rewards are the instructor's own estimates, and in training runs 10 times this rate cost 0.15 points.
 */
export const STUDY = { batch: 12, rate: 0.00003, pull: 100, tryFirst: 0.08, tryAlways: 0.03 }
/** Values are counted in thirtieths of an exam point, which keeps them near 1. */
export const REWARD = 30
/** `future`: how much a reward one question ahead counts. `second`: what a second of study time costs. Tuned on made-up learners. */
export const PLAN = { future: 0.95, second: 0.008 }
/** The most one question can count for. */
const MOST = 3
/** Showing the rule first takes this many seconds more. */
const SHOW = 6
/** Seconds a question usually takes with reading the explanation, by the chance of a right answer. */
const usual = (p: number, move: number) => 14.2 - 2.9 * p + (move === 3 ? SHOW : 0)

const GAIN_SPAN = 1 - SLIP.mc - GUESS.mc

/** What a strategy brings right away, minus the time it takes. The network starts from this and learns what comes later. */
const direct = (s: Float32Array, m: number): number => { const k = ABOUT + 3 * m; return s[k] ? s[k + 1] - PLAN.second * usual(s[k + 2], m) : 0 }

export class Coach {
  brain: Brain
  values: Values
  /** The weights from training. They set the targets while learning live, which keeps Q-learning stable. */
  private trained: Float32Array
  /** How much better or worse things were remembered later than expected, by the strategy that taught them. */
  effects: { g: Guess; n: number }[] = MOVES.map(() => ({ g: { mean: 0, v: 0.01 }, n: 0 }))
  /** How often each strategy was used. */
  used: number[] = MOVES.map(() => 0)
  turns: Turn[] = []
  /** The move that was just rewarded, until it is known what comes next. */
  open?: { s: Float32Array; move: number; reward: number }
  private rand: Rand
  /* A survey of every unit, kept until something changes. */
  private now: Float32Array
  private later: Float32Array
  private gain: Float32Array
  private stamp: Float64Array
  private seen: Int32Array
  /** How long a survey stays good. Longer when simulating. */
  patience = 0

  constructor(brain: Brain, weights?: Float32Array, rand: Rand = seeded(Date.now() >>> 0)) {
    this.brain = brain
    this.rand = rand
    this.values = new Values(Q_LAYERS, weights ? undefined : rand, direct)
    if (weights) this.values.p.w.set(weights)
    /* Untrained, the network adds nothing, and the coach goes by the immediate gain. */
    else this.values.quiet()
    this.trained = this.values.p.w.slice()
    const n = brain.course.units.length
    this.now = new Float32Array(n); this.later = new Float32Array(n); this.gain = new Float32Array(n)
    this.stamp = new Float64Array(n).fill(-1); this.seen = new Int32Array(n).fill(-1)
  }

  /** For every unit: is it known now, will it be known on test day, and what would asking it now add? */
  private survey(at: number, test: number) {
    const { brain: B, now, later, gain, stamp, seen } = this
    const left = B.days(test - at)
    /*
     * Asked now, it comes to mind (then the memory gets stronger), or the explanation teaches it, or neither, and it stays as it was.
     * The gain is the chance on test day after all that, minus the chance if it is not asked.
     */
    const plan = (m: Memory, days: number, taught: Memory, misses: number) => {
      const r = B.holds(m, days), whole = B.holds(m, days + left), strong = B.holds(reviewMemory(m, days, 3), left), again = B.holds(taught, left)
      const stick = B.stick(undefined, misses)
      return { r, whole, gain: (x: number) => Math.max(0, x * r * strong + (1 - x * r) * stick * again + (1 - stick) * x * (1 - r) * whole - x * whole) }
    }
    const old = plan(KNOWN, B.age(at), firstMemory(1), 0)
    B.course.units.forEach((u, i) => {
      const t = B.traces[i]
      if (!t) { const k = B.old(i); now[i] = k * old.r; later[i] = k * old.whole; gain[i] = u.weight * GAIN_SPAN * old.gain(k); return }
      if (seen[i] === t.pos && at - stamp[i] <= this.patience) return
      seen[i] = t.pos; stamp[i] = at
      const days = B.days(at - t.at), p = plan(t.m, days, reviewMemory(t.m, days, 1), t.n - t.r)
      now[i] = t.k * p.r; later[i] = t.k * p.whole; gain[i] = u.weight * GAIN_SPAN * p.gain(t.k)
    })
  }

  /**
   * Which units may be asked now. When the rules leave nothing at all, `loose` drops them one by one:
   * first the limit on repeats, then the one on look-alikes and topics, then shorter gaps.
   */
  private rules(at: number, loose: number): (i: number) => boolean {
    const { n, traces: T, recent, sitting, course: { units } } = this.brain
    const full = new Set<number>()
    let stop = -1
    if (loose < 2) {
      const seen = new Map<number, number>()
      for (const x of recent.slice(0, 9)) for (const g of units[x.unit].groups) { const c = (seen.get(g) ?? 0) + 1; seen.set(g, c); if (c >= GROUP) full.add(g) }
      const run = recent.slice(0, TOPIC)
      if (run.length === TOPIC && run.every((x) => units[x.unit].topic === units[run[0].unit].topic)) stop = units[run[0].unit].topic
    }
    const again = loose >= 1 || !recent.slice(0, REPEAT - 1).some((x) => x.again), open = at - sitting.last <= SITTING_GAP
    const cut = loose >= STEPS - 2 ? 0.5 : 1
    return (i) => {
      const u = units[i], t = T[i]
      if (u.topic === stop || (full.size && u.groups.some((g) => full.has(g)))) return false
      if (!t) return true
      const between = n - t.pos - 1, here = open && t.at >= sitting.start
      if (here && !again) return false
      if (loose >= STEPS) return between >= 1
      if (loose >= STEPS - 1) return between >= AFTER_MISS[0]
      const k = Math.min(3, Math.abs(t.run) - 1)
      if (!t.ok) return between >= AFTER_MISS[Math.min(2, k)]
      if (k <= 0 && here && t.missed !== undefined && t.missed >= sitting.start) return between >= RECHECK * cut
      if (!here && at - t.at >= AFTER_RIGHT.hours[k] * 60 * MINUTE * cut) return true
      return between >= AFTER_RIGHT.questions[k] * cut && at - t.at >= AFTER_RIGHT.minutes[k] * MINUTE * cut
    }
  }
  /** Whether one unit may be asked now. */
  allowed(i: number, at: number, loose = 0): boolean { return this.rules(at, loose)(i) }

  /** The best question for each strategy. Nothing when a strategy has nothing to work with. */
  offers(at: number, test: number): (Offer | null)[] {
    this.survey(at, test)
    for (let loose = 0; loose <= STEPS; loose++) { const o = this.search(at, loose); if (o.some(Boolean)) return o }
    return MOVES.map(() => null)
  }
  private search(at: number, loose: number): (Offer | null)[] {
    const { brain: B, now, gain, rand } = this
    const { units, topics } = B.course, may = this.rules(at, loose), teach = !B.recent.slice(0, TEACH - 1).some((x) => x.taught)
    const best: { i: number; v: number }[] = MOVES.map(() => ({ i: -1, v: -1 }))
    const bid = (m: number, i: number, v: number) => { const x = v * (0.9 + 0.2 * rand()); if (x > best[m].v) { best[m].i = i; best[m].v = x } }
    /* The topic where the most exam points are still missing, per question about it. */
    const need = topics.map(() => 0), size = topics.map(() => 0)
    units.forEach((u, i) => { need[u.topic] += u.weight * (1 - now[i]); size[u.topic] += u.weight })
    let weak = 0
    topics.forEach((_, t) => { if (need[t] / Math.max(0.01, size[t]) > need[weak] / Math.max(0.01, size[weak])) weak = t })
    let sum = 0, mixed = -1
    units.forEach((u, i) => {
      if (!may(i)) return
      const t = B.traces[i]
      if (!t) {
        bid(2, i, gain[i])
        if (teach && now[i] < 0.62) bid(3, i, gain[i])
        if (now[i] > 0.8) bid(6, i, now[i] * (0.3 + u.weight))
      } else {
        if (!t.ok) bid(0, i, gain[i])
        else if (now[i] < 0.93) bid(1, i, gain[i])
        if (t.ok && now[i] > 0.88) bid(6, i, Math.min(1, (B.n - t.pos) / 60) * (0.3 + u.weight))
      }
      if (u.topic === weak) bid(4, i, gain[i])
      for (const j of u.alike) { const o = B.traces[j]; if (o && B.n - o.pos <= (o.ok ? 12 : 40)) { bid(5, i, (gain[i] + 0.002) * (o.ok ? 1 : 1.6)); break } }
      sum += u.weight; if (rand() * sum < u.weight) mixed = i
    })
    best[7].i = mixed
    return best.map(({ i }, m) => {
      if (i < 0) return null
      /* Shown first, it can sink in twice: before the question and after it. */
      const more = m === 3 ? 2 - B.stick(undefined, B.traces[i] ? B.traces[i]!.n - B.traces[i]!.r : 0) : 1
      return { unit: i, gain: gain[i] * more, p: m === 3 ? B.shown(i, at) : GUESS.mc + GAIN_SPAN * now[i] }
    })
  }

  /** The situation in numbers: how far along the learner is, how they are doing right now, and what each strategy has to offer. */
  situation(at: number, test: number, offers: (Offer | null)[]): Float32Array {
    const { brain: B, now, later } = this
    const { units, topics } = B.course, s = B.sitting
    const v = new Float32Array(S_SIZE)
    let all = 0, fresh = 0, wrong = 0, fading = 0, solid = 0, today = 0, exam = 0, seenSum = 0, seenN = 0
    const topicNow = new Float64Array(topics.length), topicAll = new Float64Array(topics.length)
    units.forEach((u, i) => {
      const t = B.traces[i], w = u.weight
      all += w; today += w * now[i]; exam += w * later[i]; topicNow[u.topic] += w * now[i]; topicAll[u.topic] += w
      if (!t) fresh += w; else { seenN++; seenSum += now[i]; if (!t.ok) wrong += w; else if (now[i] < 0.85) fading += w; else solid += w }
    })
    const cold = at - s.last > SITTING_GAP
    let weakest = 1
    for (let t = 0; t < topics.length; t++) if (topicAll[t]) weakest = Math.min(weakest, topicNow[t] / topicAll[t])
    v[0] = fresh / all; v[1] = (wrong / all) * 4; v[2] = (fading / all) * 2; v[3] = solid / all; v[4] = today / all; v[5] = exam / all
    v[6] = clamp((test - at) / DAY, 0, 7) / 7; v[7] = cold ? 0 : Math.log1p(s.n) / 4; v[8] = B.fast; v[9] = B.slow; v[10] = cold ? 0 : clamp(s.z, -2, 2) / 2
    v[11] = cold ? 0 : Math.min(s.slump, 4) / 4; v[12] = cold ? 0 : Math.min(s.run, 8) / 8
    v[13] = weakest; v[14] = seenN ? seenSum / seenN : 0
    v[15] = clamp(B.ability.mean, -2, 2) / 2; v[16] = clamp(B.keep.mean, -1.5, 1.5); v[17] = clamp(B.learn.mean, -1.5, 1.5)
    v[18] = cold ? 0 : clamp((at - s.start) / (40 * MINUTE), 0, 1.5)
    offers.forEach((o, m) => { if (o) { const k = ABOUT + 3 * m; v[k] = 1; v[k + 1] = clamp(o.gain * REWARD, 0, MOST); v[k + 2] = o.p } })
    return v
  }

  /** The long-run value of every strategy in a situation, in thirtieths of an exam point. */
  worth(s: Float32Array, weights?: Float32Array): number[] { const out = this.values.run(s, weights); return Array.from(out[out.length - 1]) }

  /**
   * Picks the next strategy. The network knows from made-up learners what tends to pay off in the long run.
   * What this learner really remembered later shifts that (Thompson sampling), and now and then it tries something else on purpose.
   */
  decide(at: number, test: number, explore = Math.max(STUDY.tryAlways, STUDY.tryFirst * Math.exp(-this.brain.n / 200))): Decision | null {
    this.brain.clock(at)
    const offers = this.offers(at, test)
    const possible = MOVES.map((_, m) => m).filter((m) => offers[m])
    if (!possible.length) return null
    const s = this.situation(at, test, offers)
    const values = this.worth(s)
    this.settle(s, offers.map(Boolean))
    let move = possible[0], top = -Infinity
    for (const m of possible) {
      const x = values[m] + this.proven(m) * s[ABOUT + 3 * m + 1]
      if (x > top) { top = x; move = m }
    }
    const trial = this.rand() < explore
    if (trial) move = possible[Math.floor(this.rand() * possible.length)]
    return { move, unit: offers[move]!.unit, offers, values, trial, s }
  }
  /** How much better this strategy worked with this learner than expected, as a share of its gain. Drawn from what is believable, and never more than half. */
  private proven(m: number): number {
    const e = this.effects[m]
    return e.n ? clamp((e.g.mean + normal(this.rand) * Math.sqrt(e.g.v)) * 2.5, -0.5, 0.5) : 0
  }

  /** Turns the learner's answer into a reward: the exam points it added, minus the time it took. */
  reward(d: Pick<Decision, 's' | 'move'>, gain: number, seconds: number): number {
    const r = clamp(gain * REWARD, -MOST, MOST) - Math.min(60, seconds) * PLAN.second
    this.used[d.move]++
    this.open = { s: d.s, move: d.move, reward: r }
    return r
  }
  /** The learner stopped early. The study time that was lost counts against the last questions, which teaches the network to keep people going. */
  stop(lost = 120) { if (this.open) { this.push({ ...this.open, reward: this.open.reward - PLAN.second * clamp(lost, 0, 300), next: new Float32Array(S_SIZE), open: [], end: true }); this.open = undefined } }
  private settle(next: Float32Array, open: boolean[]) { if (this.open) { this.push({ ...this.open, next, open, end: false }); this.open = undefined } }
  private push(t: Turn) { this.turns.push(t); if (this.turns.length > 240) this.turns.shift() }

  /** A later check of something shows whether the strategy that taught it worked. This is a real result, not an estimate. */
  check(step: Step, wasMove: number, minutes: number) {
    if (wasMove < 0 || minutes < 8) return
    const e = this.effects[wasMove], v = 1 / (1 / e.g.v + 1 / 0.18)
    e.g.mean += (v / 0.18) * ((step.ok ? 1 : 0) - step.p - e.g.mean); e.g.v = v; e.n++
  }

  /** The slopes of one round of deep Q-learning (double DQN) on past turns. `steady` is an older copy that sets the targets. Returns the average error. */
  lesson(turns: Turn[], steady: Float32Array): number {
    let err = 0
    for (const t of turns) {
      let target = t.reward
      if (!t.end) {
        const mine = this.worth(t.next)
        let pick = -1
        t.open.forEach((ok, m) => { if (ok && (pick < 0 || mine[m] > mine[pick])) pick = m })
        if (pick >= 0) target += PLAN.future * this.worth(t.next, steady)[pick]
      }
      err += this.values.learn(t.s, t.move, target, 1 / turns.length)
    }
    return err / turns.length
  }
  /** Learns a little from this learner's own turns. Meant for idle moments. */
  study({ batch, rate, pull } = STUDY): number {
    if (this.turns.length < 8) return 0
    const err = this.lesson(Array.from({ length: batch }, () => this.turns[Math.floor(this.rand() * this.turns.length)]), this.trained)
    this.values.p.nudge(rate, this.trained, pull)
    return err
  }
}
export type { Turn }

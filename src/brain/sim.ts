import { Brain, DAY, GUESS } from './brain.ts'
import type { Answer, Kind } from './brain.ts'
import { Coach } from './coach.ts'
import type { Turn } from './coach.ts'
import type { Course } from './course.ts'
import { passOdds } from './exam.ts'
import { firstMemory, recall, reviewMemory } from './memory.ts'
import type { Memory } from './memory.ts'
import { clamp, normal, seeded, sigmoid } from './rand.ts'
import type { Rand } from './rand.ts'

/*
 * Made-up learners, for training and testing only. The app never loads this file.
 */

const MINUTE = 60_000

/** Wrong answers despite knowing it. Being tired and mixing things up come on top. */
const SLIPS: Record<Kind, number> = { mc: 0.05, verdict: 0.06, dial: 0.1, order: 0.1, tap: 0.06, wheels: 0.06, pick: 0.05 }
/** Seconds to answer, apart from reading. */
const THINK: Record<Kind, number> = { mc: 3.4, verdict: 2.8, dial: 5.5, order: 9.5, tap: 4, wheels: 5, pick: 3.3 }
/** How often each type of question comes up when the coach asks about any fact. `hard` is the share of exam-level ones among them, which only the handbook rules have here. tests/brain-sim.test.ts compares this with the real questions. */
export const SHARES: { kind: Kind; share: number; hard: number }[] = [
  { kind: 'mc', share: 0.773, hard: 0.015 }, { kind: 'verdict', share: 0.086, hard: 0 }, { kind: 'dial', share: 0.085, hard: 0 }, { kind: 'pick', share: 0.025, hard: 0 }, { kind: 'tap', share: 0.017, hard: 0 }, { kind: 'order', share: 0.007, hard: 0 }, { kind: 'wheels', share: 0.007, hard: 0 },
]
/** A question like the ones on a drive. The plan and its tests use the real ones, see scripts/train/week.ts. */
export const anyQuestion = (r: Rand): { kind: Kind; hard: boolean; chars: number } => {
  let x = r(), i = 0
  while (i < SHARES.length - 1 && x >= SHARES[i].share) { x -= SHARES[i].share; i++ }
  return { kind: SHARES[i].kind, hard: r() < SHARES[i].hard, chars: 70 + Math.floor(90 * r()) }
}

/** The rules a made-up mind follows. */
export interface World {
  /** What people know before they start: average, and how much people, topics and single facts differ. */
  start: { mean: number; person: number; topic: number; fact: number }
  /** `fsrs` fades like the instructor's own model. `half-life` halves again and again, and each success doubles or triples the time. */
  fade: 'fsrs' | 'half-life'
  /** How much people differ in how well memories hold. Works as a power on the curve. */
  keep: number
  /** Chance that an explanation sticks, on a logit scale: average and spread. */
  stick: { mean: number; person: number }
  /** Added to the usual guess and slip rates. */
  guess: number
  slip: number
  /** Minutes until people get tired. */
  stamina: number
  /** How much a miss annoys, compared with normal. */
  temper: number
  /** Most that look-alikes can confuse someone. */
  mix: number
  /** Time to answer when it is known and when it is not, compared with normal. */
  speed: [known: number, unknown: number]
  /** Exam-level questions offer mistakes that people really make: a guess is right less often by this much, and a slip happens more often by half of it. */
  trap: number
  /** How often people admit that a right answer was a guess. Only the coach asks. */
  honest: number
}
export const WORLD: World = {
  start: { mean: 0.1, person: 0.85, topic: 0.6, fact: 0.9 }, fade: 'fsrs', keep: 0.5, stick: { mean: 2.2, person: 0.8 }, guess: 0, slip: 0, stamina: 28, temper: 1, mix: 0.3, speed: [0.9, 1.25], trap: 0.08, honest: 0.3,
}
/** Learners the instructor was not trained for: they forget by another law, guess and slip more, tire sooner and learn less from one explanation. */
export const OTHER_WORLD: World = {
  start: { mean: -0.3, person: 1.1, topic: 0.4, fact: 1.4 }, fade: 'half-life', keep: 0.8, stick: { mean: 1.2, person: 1 }, guess: 0.07, slip: 0.05, stamina: 16, temper: 1.6, mix: 0.45, speed: [0.97, 1.06], trap: 0.12, honest: 0.15,
}

/** A different world for every learner, for training. All of them forget by the same law, so OTHER_WORLD stays a real test. */
export const anyWorld = (r: Rand): World => {
  const near = (m: number, s: number) => m + s * normal(r)
  return {
    start: { mean: near(0.1, 0.4), person: 0.5 + 0.6 * r(), topic: 0.3 + 0.6 * r(), fact: 0.5 + r() }, fade: 'fsrs', keep: 0.3 + 0.5 * r(), stick: { mean: near(2.1, 0.5), person: 0.5 + 0.6 * r() },
    guess: clamp(near(0, 0.04), -0.08, 0.1), slip: clamp(near(0, 0.02), -0.03, 0.06), stamina: 28 * Math.exp(near(0, 0.3)), temper: Math.exp(near(0, 0.3)), mix: 0.5 * r(), speed: [near(0.92, 0.05), near(1.2, 0.1)], trap: 0.16 * r(), honest: 0.6 * r(),
  }
}

/** Half-life in days, for the other law of forgetting. */
interface Half { h: number }
type Mem = Memory | Half
const isHalf = (m: Mem): m is Half => 'h' in m
const fadeOf = (m: Mem, days: number) => (isHalf(m) ? 0.5 ** (Math.max(0, days) / m.h) : recall(m, days))

/**
 * A made-up learner with a hidden mind. Every person is different: what they already know, how fast they learn and forget,
 * how easily they mix up look-alikes, how soon they get tired and how quickly they give up after mistakes.
 */
export class Learner {
  course: Course
  world: World
  private r: Rand
  known: boolean[]
  memory: (Mem | undefined)[]
  at: number[]
  private power: number[]
  private stick: number
  private pace: number
  private stamina: number
  private temper: number
  private mix: number
  private apart: boolean[]
  private recent: number[] = []
  private met = false
  private began = 0
  private upset = 0
  private bored = 0

  constructor(course: Course, r: Rand, world: World = WORLD) {
    this.course = course; this.r = r; this.world = world
    const { start, keep: spread, stick } = world
    const ability = start.mean + start.person * normal(r), topics = course.topics.map(() => start.topic * normal(r))
    const keep = spread * normal(r)
    this.known = course.units.map((u) => r() < sigmoid(ability + topics[u.topic] - (u.number ? 0.7 : 0) + start.fact * normal(r)))
    this.memory = this.known.map((k) => (k ? this.old() : undefined))
    this.at = this.known.map(() => -Infinity)
    this.power = course.units.map(() => Math.exp(-keep - 0.35 * normal(r)))
    this.stick = clamp(sigmoid(stick.mean + stick.person * normal(r)), 0.2, 0.97)
    this.pace = Math.exp(0.35 * normal(r))
    this.stamina = world.stamina * Math.exp(0.5 * normal(r))
    this.temper = world.temper * Math.exp(0.5 * normal(r))
    this.mix = world.mix * r()
    this.apart = this.known.map(() => false)
  }
  /** A new sitting. From the first one on, what was known before slowly fades, whether it is asked or not. */
  sit(at: number) { if (!this.met) { this.met = true; this.at.fill(at) } this.began = at; this.upset = 0; this.bored = 0; this.recent = [] }

  /* Knowledge from before lasts long. New knowledge starts out fragile. */
  private old(): Mem { return this.world.fade === 'fsrs' ? { ...firstMemory(4), long: 60, short: 48 } : { h: 90 } }
  private fresh(): Mem { return this.world.fade === 'fsrs' ? firstMemory(1) : { h: 2 } }
  /** Remembering makes it stronger. Right away that hardly helps, after a real gap it helps a lot. */
  private stronger(m: Mem, days: number): Mem { return isHalf(m) ? { h: m.h * (1 + 1.6 * (1 - 0.5 ** ((3 * Math.max(0, days)) / m.h))) } : reviewMemory(m, days, 3) }
  private tired(at: number) { return 1 - Math.exp(-Math.max(0, at - this.began) / MINUTE / this.stamina) }
  private gone(i: number, at: number) { return (at - this.at[i]) / DAY }
  private fade(i: number, at: number) { const m = this.memory[i]; return m && this.met ? fadeOf(m, this.gone(i, at)) ** this.power[i] : 1 }
  private guess(k: Kind, hard = false) { return clamp(GUESS[k] + this.world.guess - (hard ? this.world.trap : 0), 0.05, 0.9) }
  private slip(k: Kind, hard = false) { return SLIPS[k] + this.world.slip + (hard ? this.world.trap / 2 : 0) }

  /** `at` is when the question comes on screen. `taught`: the rule was shown right before. `silent`: as in a test, no explanation follows. */
  answer(i: number, kind: Kind, chars: number, at: number, taught: boolean, { hard = false, silent = false } = {}): Required<Pick<Answer, 'ok' | 'ms' | 'switches' | 'dwell' | 'guessed'>> {
    if (!this.met) this.sit(at)
    const { r } = this, tired = this.tired(at)
    const there = this.recalls(i, at) || (taught && this.teach(i, at, 1))
    const near = this.course.units[i].alike.some((j) => this.recent.includes(j))
    const mixed = there && !this.apart[i] && this.course.units[i].alike.length > 0 && r() < this.mix
    if (near) this.apart[i] = true
    const rapid = r() < 0.12 * tired * tired
    const ok = rapid || !there || mixed ? r() < this.guess(kind, hard) : r() > this.slip(kind, hard) + 0.1 * tired
    const base = 1000 * (THINK[kind] + chars * 0.045) * this.pace * (1 + 0.25 * tired) * Math.exp(0.38 * normal(r))
    const ms = rapid ? 500 + 700 * r() : base * this.world.speed[there && !mixed ? 0 : 1]
    const dwell = (ok ? 1200 + 2200 * r() : 2500 + 5500 * r()) * (1 - 0.45 * tired * r())
    /* Someone who knew it and slipped is only reminded. The explanation teaches those who did not know. */
    if (there) this.strengthen(i, at)
    else if (!silent) this.teach(i, at, (1 - 0.35 * tired) * (dwell < 1400 ? 0.7 : 1))
    this.recent.unshift(i); this.recent.length = Math.min(this.recent.length, 7)
    this.upset = this.upset * 0.78 + (ok ? 0 : this.temper); this.bored = this.bored * 0.85 + (ok && there && !near && this.fade(i, at) > 0.97 && !taught ? 0.35 : 0)
    return { ok, ms: Math.round(ms), switches: !there && r() < 0.2 ? 1 : 0, dwell: silent ? 0 : Math.round(dwell), guessed: ok && !silent && !taught && r() < (there && !rapid ? 0.01 : this.world.honest) }
  }
  /** Reads a rule card, which covers all of these. What comes to mind gets stronger, and the rest is taught. Says whether all of it came to mind. */
  read(units: number[], at: number): boolean {
    if (!this.met) this.sit(at)
    let all = true
    for (const i of units) if (this.recalls(i, at)) this.strengthen(i, at); else { all = false; this.teach(i, at, 1 - 0.35 * this.tired(at)) }
    return all
  }
  private strengthen(i: number, at: number) { this.memory[i] = this.stronger(this.memory[i]!, this.gone(i, at)); this.at[i] = at }
  private recalls(i: number, at: number) { return this.known[i] && this.r() < this.fade(i, at) }
  /** Explains something that did not come to mind. Says whether it stuck. If not, everything stays as it was. */
  private teach(i: number, at: number, care: number): boolean {
    if (this.r() > this.stick * care) return false
    /* Something forgotten comes back as strong as it was. */
    this.memory[i] ??= this.fresh()
    this.known[i] = true; this.at[i] = at
    return true
  }
  /** People stop when they are tired, fed up or bored. */
  quits(at: number): boolean { const t = this.tired(at); return this.r() < clamp(0.002 + 0.018 * Math.max(0, this.upset - 1.6) + 0.014 * t * t + 0.012 * Math.max(0, this.bored - 1), 0, 0.3) }

  /** The true chance of a right answer to each unit at a given time. Only the simulator can see this. */
  truth(at: number): number[] {
    const g = this.guess('mc'), s = this.slip('mc')
    return this.course.units.map((u, i) => { const k = this.known[i] ? this.fade(i, at) * (this.apart[i] || !u.alike.length ? 1 : 1 - this.mix) : 0; return g + (1 - s - g) * k })
  }
  /** Exam points that one unit brings on average at a given time. */
  worth(i: number, at: number): number {
    const u = this.course.units[i], g = this.guess('mc')
    const k = this.known[i] ? this.fade(i, at) * (this.apart[i] || !u.alike.length ? 1 : 1 - this.mix) : 0
    return u.weight * (g + (1 - this.slip('mc') - g) * k)
  }
  points(at: number): number { const p = this.truth(at); return this.course.units.reduce((s, u, i) => s + u.weight * p[i], 0) }
  exam(at: number, need: number): { score: number; pass: number } {
    const p = this.truth(at), rows = this.course.tests.map((t) => t.map((i) => p[i]))
    return { score: rows.reduce((s, ps) => s + (ps.reduce((a, b) => a + b, 0) * 36) / ps.length, 0) / rows.length, pass: rows.reduce((s, ps) => s + passOdds(ps, Math.ceil((need / 36) * ps.length)), 0) / rows.length }
  }
}

/* ---------- Ways to choose what comes next ---------- */

export interface Choice { unit: number; /** The rule is shown first. */ taught: boolean; move?: number; s?: Float32Array }
export type Policy = (c: Coach, at: number, test: number, r: Rand) => Choice | null

const byWeight = new WeakMap<Course, number[]>()
const ranked = (c: Course) => { let o = byWeight.get(c); if (!o) { o = c.units.map((_, i) => i).sort((a, b) => c.units[b].weight - c.units[a].weight); byWeight.set(c, o) } return o }
/** The unit that waited longest, among those that pass. */
const oldest = (B: Brain, fits: (i: number) => boolean) => { let best = 0, at = Infinity; B.traces.forEach((t, i) => { const w = t ? t.pos : -1; if (w < at && fits(i)) { at = w; best = i } }); return best }

export const POLICIES: Record<string, () => Policy> = {
  /** Work through the 20 tests one after the other, like on a website. */
  'tests in order': () => { let k = 0; return (c) => { const all = c.brain.course.tests.flat(); return { unit: all[k++ % all.length], taught: false } } },
  random: () => (c, _at, _test, r) => ({ unit: Math.floor(r() * c.brain.course.units.length), taught: false }),
  /** Flashcard boxes: misses come back soon, then after 10 minutes, a day and three days. New cards start with the most asked. */
  flashcards: () => (c, at) => {
    const B = c.brain
    let due = -1, late = 0
    B.traces.forEach((t, i) => { if (!t || B.n - t.pos < 5) return; const wait = !t.ok ? 2 * MINUTE : [10 * MINUTE, DAY, 3 * DAY][Math.min(2, Math.max(0, t.r - (t.n - t.r) - 1))]; const over = (at - t.at) / wait; if (over > 1 && over > late) { late = over; due = i } })
    if (due >= 0) return { unit: due, taught: false }
    const next = ranked(B.course).find((i) => !B.traces[i])
    return { unit: next ?? ranked(B.course)[0], taught: false }
  },
  /** What the tests ask most comes first. Misses come back after five questions. */
  'most asked first': () => (c) => {
    const B = c.brain, missed = ranked(B.course).find((i) => B.traces[i]?.ok === false && B.n - B.traces[i]!.pos >= 5)
    return { unit: missed ?? ranked(B.course).find((i) => !B.traces[i]) ?? oldest(B, () => true), taught: false }
  },
  /** Always the topic with the lowest share of right answers so far. */
  'weakest topic first': () => (c) => {
    const B = c.brain, { units, topics } = B.course, n = topics.map(() => 2), ok = topics.map(() => 1)
    B.traces.forEach((t, i) => { if (t) { n[units[i].topic]++; if (t.ok) ok[units[i].topic]++ } })
    let weak = 0
    topics.forEach((_, t) => { if (ok[t] / n[t] < ok[weak] / n[weak]) weak = t })
    return { unit: oldest(B, (i) => units[i].topic === weak && (!B.traces[i] || B.n - B.traces[i]!.pos >= 5)), taught: false }
  },
  /** Always the question that adds the most points right now, by the instructor's own estimate. */
  'biggest gain': () => (c, at, test) => { const o = c.offers(at, test); let m = -1; o.forEach((x, i) => { if (x && i !== 3 && i !== 6 && i !== 7 && (m < 0 || x.gain > o[m]!.gain)) m = i }); return m < 0 ? null : { unit: o[m]!.unit, taught: false } },
}
/** The coach. Without `explore` it tries other things now and then, as in the app. */
export const withNetwork = (explore?: number): Policy => (c, at, test) => { const d = c.decide(at, test, explore); return d && { unit: d.unit, taught: d.move === 3, move: d.move, s: d.s } }

/* ---------- A life ---------- */

const START = Date.UTC(2027, 0, 4, 16)

export interface Life { score: number; pass: number; before: number; answers: number }
export interface Hooks {
  turn?: (t: Turn[]) => void
  answer?: (a: Answer, b: Brain, l: Learner, test: number) => void
  brain?: Brain
  world?: World
  /** Rewards from the learner's hidden mind (for training), or from the instructor's own estimate, as in the app. */
  estimate?: boolean
  /** The network goes on learning from this learner, as in the app. */
  study?: boolean
}

/** Lets one made-up learner practice for some days, then takes the exam. */
export const live = (course: Course, seed: number, policy: Policy, coach: (b: Brain) => Coach, need: number, on?: Hooks): Life => {
  const mind = seeded(seed), r = seeded(seed ^ 0x5bd1e995), life = seeded(seed ^ 0x2545f491)
  const who = new Learner(course, mind, on?.world)
  const brain = on?.brain ?? new Brain(course, undefined, true)
  const c = coach(brain)
  c.patience = 4 * MINUTE
  /* How much time someone has does not depend on what they are asked. */
  const days = 1 + Math.floor(life() * 6), sittings = 1 + Math.floor(life() * 3), minutes = 6 + life() * 20
  const test = START + days * DAY
  const before = who.exam(START, need).score
  for (let d = 0; d < days; d++) for (let k = 0; k < sittings; k++) {
    let at = START + d * DAY + (k * 4 + life() * 2) * 60 * MINUTE
    const end = at + minutes * MINUTE
    who.sit(at)
    while (at < end) {
      const next = policy(c, at, test, r)
      if (!next) break
      const { kind, hard, chars } = anyQuestion(r)
      const from = at
      if (next.taught) at += 5000 + 2000 * r()
      const t = brain.traces[next.unit], truth = next.s && !on?.estimate ? who.worth(next.unit, test) : 0
      const got = who.answer(next.unit, kind, chars, at, next.taught, { hard })
      at += got.ms
      const a: Answer = { at, about: course.units[next.unit].id, q: '', kind, hard, chars, hour: (new Date(at).getUTCHours() + 16) % 24, ...got, guessed: got.guessed && next.move !== undefined, move: next.move, taught: next.taught, ...(next.taught ? { shown: 0 } : {}) }
      const step = brain.observe(a, test)!
      on?.answer?.(a, brain, who, test)
      at += got.dwell + 1000
      if (next.s) { c.reward({ s: next.s, move: next.move! }, on?.estimate ? step.gain : who.worth(next.unit, test) - truth, (at - from) / 1000); if (t) c.check(step, t.move, (a.at - t.at) / MINUTE) }
      if (who.quits(at)) { if (next.s) c.stop((end - at) / 1000); break }
      if (on?.study) c.study()
      if (c.turns.length > 60 && on?.turn) { on.turn(c.turns); c.turns = [] }
    }
  }
  if (on?.turn) on.turn(c.turns)
  return { ...who.exam(test, need), before, answers: brain.n }
}

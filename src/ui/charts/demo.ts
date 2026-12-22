import { night, trouble } from '../../../bank/conditions.ts'
import { park, passing, space, speed } from '../../../bank/driving.ts'
import { car, crash, dui } from '../../../bank/law.ts'
import { first, lights, markings, turns } from '../../../bank/road.ts'
import { big, people } from '../../../bank/sharing.ts'
import { colors, rules, warn } from '../../../bank/signs.ts'
import type { Answer, Kind } from '../../brain/brain.ts'
import { MOVES } from '../../brain/coach.ts'
import { addHabit } from '../../brain/habits.ts'
import { addPoint, newMind } from '../../brain/mind.ts'
import type { Mind } from '../../brain/mind.ts'
import { seeded } from '../../brain/rand.ts'
import type { Rand } from '../../brain/rand.ts'
import { Learner } from '../../brain/sim.ts'
import { CONCEPT } from '../../data'
import type { Question } from '../../data'
import { indexBank } from '../../lib/bank'
import { EXAM_PASS, answerText } from '../../lib/engine'
import type { Signal } from '../../lib/signals'

/* A made-up learner, for the demo page and the tests. The app itself never uses this. */

const groups = [warn, rules, colors, lights, markings, turns, first, people, big, speed, space, passing, park, night, trouble, car, dui, crash]
/** The same questions as bank/index.ts, without its version, which needs Node. */
export const demoBank = indexBank({ version: 'demo', topics: groups.map(({ id, name, blurb }) => ({ id, name, blurb })), facts: groups.flatMap((g) => g.facts) })

const HOUR = 3_600_000
/** When the sittings before the latest one ended, in hours ago. */
const BEFORE = [5, 21, 27, 46, 51, 70, 75, 94, 99, 118]
const SITTING = 40

export class DemoLearner {
  mind: Mind = newMind(demoBank)
  recent: Signal[] = []
  private who: Learner
  private r: Rand
  private seq = 0
  readonly test: number
  constructor(test: number, seed = 21) { this.test = test; this.r = seeded(seed); this.who = new Learner(this.mind.course, seeded(seed + 1)) }

  sit(at: number) { this.who.sit(at) }
  /** One question with its answer. Returns how long it all took. */
  answer(at: number): number {
    const { course, brain, coach, habits } = this.mind
    const d = coach.decide(at, this.test)
    if (!d) return 1000
    const unit = course.units[d.unit], move = MOVES[d.move], taught = move === 'teach'
    const all: Question[] = demoBank.fact.get(unit.id)?.questions ?? CONCEPT.get(unit.id)!.questions
    const q = all[Math.floor(this.r() * all.length)], chars = q.q.length + 60
    const t = brain.traces[d.unit], got = this.who.answer(d.unit, q.kind as Kind, chars, at, taught)
    const when = new Date(at), hour = when.getHours() + when.getMinutes() / 60
    const a: Answer = { at, about: unit.id, q: q.id, kind: q.kind as Kind, chars, hour, first: Math.round((got.ms ?? 0) * 0.6), move: d.move, taught, ...got }
    const step = brain.observe(a, this.test)!
    const took = ((got.ms ?? 0) + (got.dwell ?? 0)) / 1000 + 1, reward = coach.reward(d, step.gain, took)
    if (t) coach.check(step, t.move, (at - t.at) / 60_000)
    coach.study()
    addHabit(habits, a, step, brain.sitting.n, t?.read)
    const f = brain.exam(this.test, EXAM_PASS)
    addPoint(this.mind, { at, n: brain.n, pass: f.pass, low: f.low, high: f.high, score: f.score })
    const row: Signal = {
      visit: '00000000-0000-4000-8000-000000000000', seq: ++this.seq, epoch: 0, at: when.toISOString(), about: unit.id, q: q.id, kind: q.kind, topic: course.topics[unit.topic], where: 'drive', ok: got.ok,
      given: got.ok ? answerText(q) : 'Something else', chars, hard: false, taught, guessed: false, ms: got.ms, first: a.first, switches: got.switches, looks: 2, away: this.r() < 0.05 ? 7000 : 0, idle: Math.round((got.ms ?? 0) * 0.5), scrolls: 1,
      input: 'mouse', dwell: got.dwell, screen: 'desktop', hour, weekday: when.getDay(), pos: brain.sitting.n, gap: t ? Math.round((at - t.at) / 1000) : undefined, p: step.p, pMemory: step.said.memory, pSkill: step.said.skill,
      pRegression: step.said.regression, pNetwork: step.said.network, before: step.before, known: step.given, after: step.after, pace: step.z, gain: step.gain, move, trial: d.trial, reward, values: d.values,
      trace: [[Math.round((got.ms ?? 0) * 0.6), 'look 1'], [got.ms ?? 0, 'press 1']],
    }
    this.recent = [row, ...this.recent].slice(0, 60)
    return took * 1000
  }
}

/** A learner who gave this many answers in the past days, the latest a moment ago. */
export const simulate = (answers: number, now: number, test: number, seed?: number): DemoLearner => {
  const who = new DemoLearner(test, seed), sittings = Math.ceil(answers / SITTING)
  for (let s = sittings - 1, left = answers; s >= 0; s--) {
    const n = Math.min(SITTING, left - s * SITTING)
    left -= n
    const end = now - (s ? BEFORE[(s - 1) % BEFORE.length] * HOUR : 0)
    let at = end - n * 25_000
    who.sit(at)
    /* Slow learners never get past the end of the sitting. */
    for (let i = 0; i < n; i++) at = Math.min(at + who.answer(at), end - (n - i) * 1000)
  }
  return who
}

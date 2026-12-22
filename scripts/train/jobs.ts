import { BANK } from '../../bank/index.ts'
import { Brain, EXPERTS, HIDDEN, LIVE, Q_SIZE, X_SIZE, label } from '../../src/brain/brain.ts'
import type { Answer, Starter } from '../../src/brain/brain.ts'
import { Coach, PLAN, REWARD, STUDY, S_SIZE } from '../../src/brain/coach.ts'
import type { Turn } from '../../src/brain/coach.ts'
import { buildCourse } from '../../src/brain/course.ts'
import { Tracer } from '../../src/brain/net.ts'
import { seeded } from '../../src/brain/rand.ts'
import { OTHER_WORLD, POLICIES, WORLD, anyWorld, live, withNetwork } from '../../src/brain/sim.ts'
import type { World } from '../../src/brain/sim.ts'
import { loadApp } from './app.ts'
import { serve } from './pool.ts'
import { week } from './week.ts'

/* What the workers can do. Each keeps its own learners in memory between jobs. */

const course = buildCourse(BANK), app = await loadApp()
export const NEED = 29
const HABITS = [...Object.values(POLICIES), () => withNetwork(1)]
/** Lets a learner practice in one of all ways: the drives above, the seven-day plan, or the plan with a drive after it. */
const practice = (s: number, world: World, brain: Brain | undefined, answer: (a: Answer, b: Brain) => void) => {
  const way = s % (HABITS.length + 2)
  if (way < HABITS.length) live(course, s, HABITS[way](), (b) => new Coach(b, undefined, seeded(s)), NEED, { world, brain, answer })
  else week(app, course, s, { world, brain, answer, drive: way === HABITS.length ? 0 : 12 })
}

interface Story { x: Float32Array[]; q: Float32Array[]; y: number[] }
const stories: Story[] = []
/** Where each of this worker's reading streams is. */
const streams: { story: number; at: number; h: Float32Array }[] = []
let net: Tracer | undefined
let dice = seeded(1)

/** Lets learners practice in different ways and keeps what the models would see. */
const gather = (from: number, count: number) => {
  for (let s = from; s < from + count; s++) {
    const story: Story = { x: [], q: [], y: [] }
    practice(s, anyWorld(seeded(s ^ 0x1f123bb5)), undefined, (_a, b) => { const w = b.pending!; story.x.push(b.memo(w)); story.q.push(w.q); story.y.push(label(w)) })
    if (story.y.length > 1) stories.push(story)
  }
  return stories.reduce((n, s) => n + s.y.length, 0)
}

/** Reads on in every stream, and returns the slopes for the network and the regression. */
const slopes = (weights: Float32Array, regression: Float32Array, count: number, length: number, seed: number) => {
  net ??= new Tracer(X_SIZE, Q_SIZE, HIDDEN, 24)
  net.p.w.set(weights); net.p.g.fill(0)
  if (streams.length !== count) { dice = seeded(seed); streams.length = 0; for (let i = 0; i < count; i++) streams.push({ story: Math.floor(dice() * stories.length), at: 0, h: net.start() }) }
  const g = new Float32Array(Q_SIZE)
  let loss = 0, simple = 0, n = 0, known = 0
  for (const s of streams) {
    if (s.at >= stories[s.story].y.length - 1) { s.story = Math.floor(dice() * stories.length); s.at = 0; s.h = net.start() }
    const { x, q, y } = stories[s.story], end = Math.min(y.length, s.at + length), h = net.start()
    const ys = y.slice(s.at, end)
    loss += net.learn(s.h, x.slice(s.at, end), q.slice(s.at, end), ys, h) * ys.length; n += ys.length
    for (let t = s.at; t < end; t++) {
      if (y[t] < 0) continue
      let z = 0
      for (let j = 0; j < Q_SIZE; j++) z += regression[j] * q[t][j]
      const p = 1 / (1 + Math.exp(-z)), e = p - y[t]
      simple -= Math.log(Math.max(1e-6, y[t] ? p : 1 - p)); known++
      for (let j = 0; j < Q_SIZE; j++) g[j] += e * q[t][j]
    }
    s.at = end; s.h = h
  }
  for (let j = 0; j < Q_SIZE; j++) g[j] /= Math.max(1, known)
  return { g: net.p.g.slice(), simple: g, loss, simpleLoss: simple, n, known }
}

export interface Guesses { p: number[][]; y: number[] }
/** How well every model predicts new learners, while it learns from each of them as in the app. */
const predict = (from: number, count: number, starter: Starter, world: 'same' | 'other', rates?: typeof LIVE): Guesses => {
  if (rates) Object.assign(LIVE, rates)
  const out: Guesses = { p: EXPERTS.map(() => [] as number[]).concat([[]]), y: [] }
  for (let s = from; s < from + count; s++) {
    const brain = new Brain(course, starter), look = brain.observe.bind(brain)
    brain.observe = (a, test, o) => { const step = look(a, test, o); if (step && !a.taught) { EXPERTS.forEach((e, k) => out.p[k].push(step.said[e])); out.p[EXPERTS.length].push(step.p); out.y.push(a.ok ? 1 : 0) } return step }
    practice(s, world === 'other' ? OTHER_WORLD : WORLD, brain, () => {})
  }
  return out
}

/** Turns in flat arrays, so they travel fast between threads. `open` has one bit per strategy that could be used next. */
export interface Drive { s: Float32Array; next: Float32Array; move: Uint8Array; reward: Float32Array; open: Uint16Array; end: Uint8Array; n: number; points: number; seconds: number }
/** The network picks what learners practice, and their hidden minds say what it was worth. */
const drive = (from: number, count: number, weights: Float32Array | undefined, explore: number, plan: typeof PLAN): Drive => {
  Object.assign(PLAN, plan)
  const all: Turn[] = []
  let points = 0, seconds = 0
  for (let s = from; s < from + count; s++) {
    live(course, s, withNetwork(explore), (b) => {
      const c = new Coach(b, weights, seeded(s)), reward = c.reward.bind(c)
      c.reward = (d, gain, sec) => { points += gain * REWARD; seconds += sec; return reward(d, gain, sec) }
      return c
    }, NEED, { world: anyWorld(seeded(s ^ 0x1f123bb5)), turn: (t) => { all.push(...t) } })
  }
  const n = all.length
  const out: Drive = { s: new Float32Array(n * S_SIZE), next: new Float32Array(n * S_SIZE), move: new Uint8Array(n), reward: new Float32Array(n), open: new Uint16Array(n), end: new Uint8Array(n), n, points, seconds }
  all.forEach((t, k) => { out.s.set(t.s, k * S_SIZE); out.next.set(t.next, k * S_SIZE); out.move[k] = t.move; out.reward[k] = t.reward; out.end[k] = t.end ? 1 : 0; out.open[k] = t.open.reduce((b, ok, m) => b | (ok ? 1 << m : 0), 0) })
  return out
}

/** How learners do in the exam after practicing one way. The same number is always the same learner with the same time. */
export interface Result { score: number; pass: number; before: number; answers: number }
const examine = (from: number, count: number, policy: string, weights: Float32Array | undefined, world: 'same' | 'other' | 'any', plan: typeof PLAN, study: boolean, how: typeof STUDY | undefined): Result[] => {
  Object.assign(PLAN, plan); if (how) Object.assign(STUDY, how)
  return Array.from({ length: count }, (_, i) => {
    const s = from + i
    return live(course, s, POLICIES[policy]?.() ?? withNetwork(study ? undefined : 0), (b) => new Coach(b, weights, seeded(s)), NEED, { world: world === 'other' ? OTHER_WORLD : world === 'any' ? anyWorld(seeded(s ^ 0x1f123bb5)) : WORLD, estimate: true, study })
  })
}

/** What the forecast said and what was true, at one point: after so many answers, or after so many days of the plan. */
export interface Honest { after: number; said: number; true: number; low: number; high: number }
/** Drives with the coach as in the app, looked at after some answers. */
const drives = (from: number, count: number, weights: Float32Array, world: 'same' | 'other', marks: number[]): Honest[] => {
  const out: Honest[] = []
  for (let s = from; s < from + count; s++) live(course, s, withNetwork(), (b) => new Coach(b, weights, seeded(s)), NEED, {
    world: world === 'other' ? OTHER_WORLD : WORLD, estimate: true, study: true,
    answer: (_a, b, who, test) => { if (marks.includes(b.n)) { const { pass, low, high } = b.exam(test, NEED); out.push({ after: b.n, said: pass, true: who.exam(test, NEED).pass, low, high }) } },
  })
  return out
}
/** The seven-day plan, looked at after every day. */
const weeks = (from: number, count: number, world: 'same' | 'other'): Honest[] =>
  Array.from({ length: count }, (_, i) => week(app, course, from + i, { world: world === 'other' ? OTHER_WORLD : WORLD })).flat().map(({ day, said, true: real }) => ({ after: day, said: said.pass, true: real.pass, low: said.low, high: said.high }))

export type Job =
  | { do: 'drives'; from: number; count: number; weights: Float32Array; world: 'same' | 'other'; marks: number[] }
  | { do: 'weeks'; from: number; count: number; world: 'same' | 'other' }
  | { do: 'drive'; from: number; count: number; weights?: Float32Array; explore: number; plan: typeof PLAN }
  | { do: 'examine'; from: number; count: number; policy: string; weights?: Float32Array; world: 'same' | 'other' | 'any'; plan: typeof PLAN; study: boolean; how?: typeof STUDY }
  | { do: 'gather'; from: number; count: number }
  | { do: 'slopes'; weights: Float32Array; regression: Float32Array; count: number; length: number; seed: number }
  | { do: 'predict'; from: number; count: number; starter: Starter; world: 'same' | 'other'; rates?: typeof LIVE }
serve((job: Job) => {
  switch (job.do) {
    case 'drives': return drives(job.from, job.count, job.weights, job.world, job.marks)
    case 'weeks': return weeks(job.from, job.count, job.world)
    case 'drive': return drive(job.from, job.count, job.weights, job.explore, job.plan)
    case 'examine': return examine(job.from, job.count, job.policy, job.weights, job.world, job.plan, job.study, job.how)
    case 'gather': return gather(job.from, job.count)
    case 'slopes': return slopes(job.weights, job.regression, job.count, job.length, job.seed)
    case 'predict': return predict(job.from, job.count, job.starter, job.world, job.rates)
  }
})

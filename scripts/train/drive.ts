import { BANK } from '../../bank/index.ts'
import { Brain } from '../../src/brain/brain.ts'
import { Coach, MOVES, PLAN, STUDY, S_SIZE } from '../../src/brain/coach.ts'
import type { Turn } from '../../src/brain/coach.ts'
import { buildCourse } from '../../src/brain/course.ts'
import { seeded } from '../../src/brain/rand.ts'
import type { Drive, Result } from './jobs.ts'
import { parts } from './pool.ts'
import type { Team } from './pool.ts'

export interface Run { name: string; policy: string; weights?: Float32Array; plan?: typeof PLAN; /** Goes on learning from the learner, as in the app. */ study?: boolean; how?: typeof STUDY }
/** Lets the same learners practice in every way and take the exam. */
export const compare = async (team: Team, runs: Run[], from: number, count: number, world: 'same' | 'other' | 'any'): Promise<Result[][]> => {
  const size = 5, jobs = runs.flatMap((r) => parts(from, count, size, { do: 'examine', policy: r.policy, weights: r.weights, world, plan: r.plan ?? PLAN, study: !!r.study, how: r.how ?? STUDY }))
  const out = await team.spread<Result[]>(jobs), per = out.length / runs.length
  return runs.map((_, i) => out.slice(i * per, (i + 1) * per).flat())
}
/** Average with a 95% interval. */
export const spreadOf = (x: number[]): { mean: number; low: number; high: number } => {
  const m = x.reduce((a, b) => a + b, 0) / x.length, se = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1) / x.length)
  return { mean: m, low: m - 1.96 * se, high: m + 1.96 * se }
}
/** Scores of every way, and the difference to one of them on the same learners. */
export const board = (runs: Run[], out: Result[][], against: number): string => runs.map((r, i) => {
  const s = spreadOf(out[i].map((x) => x.score)), d = spreadOf(out[i].map((x, k) => x.score - out[against][k].score)), p = spreadOf(out[i].map((x) => x.pass)), dp = spreadOf(out[i].map((x, k) => x.pass - out[against][k].pass))
  return `  ${r.name.padEnd(26)} score ${s.mean.toFixed(2)}  pass ${(100 * p.mean).toFixed(1)}%  answers ${spreadOf(out[i].map((x) => x.answers)).mean.toFixed(0)}  compared: ${d.mean >= 0 ? '+' : ''}${d.mean.toFixed(3)} (${d.low.toFixed(3)} to ${d.high.toFixed(3)}), pass ${(100 * dp.mean).toFixed(1)} (${(100 * dp.low).toFixed(1)} to ${(100 * dp.high).toFixed(1)}) points`
}).join('\n')

export interface Lessons { rounds: number; learners: number; steps: number; batch: number; rate: number; plan: typeof PLAN; seed: number }
/**
 * Double deep Q-learning. Each round, new learners practice with the current network, which sometimes tries something else on purpose.
 * Then the network learns from a mix of all turns so far. An average over the last rounds is kept, because it is steadier than any single one.
 */
export const trainCoach = async (team: Team, o: Lessons, say: (s: string) => void, look?: (weights: Float32Array, round: number) => Promise<void>): Promise<Float32Array> => {
  Object.assign(PLAN, o.plan)
  const coach = new Coach(new Brain(buildCourse(BANK), undefined, true), undefined, seeded(o.seed)), net = coach.values.p, r = seeded(o.seed + 1)
  const seen: Drive[] = [], from: number[] = []
  let total = 0, steady = net.w.slice(), average = net.w.slice(), kept = 0
  const turn = (k: number): Turn => {
    let lo = 0, hi = from.length - 1
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (from[m] <= k) lo = m; else hi = m - 1 }
    const d = seen[lo], i = k - from[lo]
    return { s: d.s.subarray(i * S_SIZE, (i + 1) * S_SIZE), next: d.next.subarray(i * S_SIZE, (i + 1) * S_SIZE), move: d.move[i], reward: d.reward[i], end: d.end[i] === 1, open: MOVES.map((_, m) => (d.open[i] >> m & 1) === 1) }
  }
  const play = (round: number) => { const weights = net.w.slice(), explore = 0.08 + 0.42 * Math.max(0, 1 - round / (o.rounds * 0.6)); return team.all<Drive>((i) => ({ do: 'drive', from: 2_000_000 + o.seed * 100_000 + (round * team.size + i) * o.learners, count: o.learners, weights, explore, plan: o.plan })) }
  let next = play(0)
  for (let round = 0; round < o.rounds; round++) {
    const got = await next
    for (const d of got) { from.push(total); seen.push(d); total += d.n }
    /* New learners start while the network learns. */
    if (round + 1 < o.rounds) next = play(round + 1)
    await new Promise((done) => setTimeout(done))
    let err = 0
    for (let k = 0; k < o.steps; k++) {
      const share = (round + k / o.steps) / o.rounds
      err += coach.lesson(Array.from({ length: o.batch }, () => turn(Math.floor(r() * total))), steady)
      net.step(o.rate * (0.04 + 0.96 * 0.5 * (1 + Math.cos(Math.PI * share))))
      if ((k + 1) % 100 === 0) steady = net.w.slice()
    }
    if (round >= o.rounds * 0.5) { kept++; for (let i = 0; i < average.length; i++) average[i] += (net.w[i] - average[i]) / kept } else average = net.w.slice()
    const sum = (f: (d: Drive) => number) => got.reduce((a, d) => a + f(d), 0)
    if ((round + 1) % Math.ceil(o.rounds / 6) === 0) { say(`round ${round + 1}: ${total} turns, error ${(err / o.steps).toFixed(4)}, ${(sum((d) => d.points) / sum((d) => d.seconds)).toFixed(4)} points a second`); await look?.(average, round + 1) }
  }
  return average
}

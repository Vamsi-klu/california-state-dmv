import { HIDDEN, KINDS, Q_SIZE, X_SIZE } from '../../src/brain/brain.ts'
import type { LIVE, Starter } from '../../src/brain/brain.ts'
import { Tracer, Weights } from '../../src/brain/net.ts'
import { seeded } from '../../src/brain/rand.ts'
import type { Guesses } from './jobs.ts'
import { parts } from './pool.ts'
import type { Team } from './pool.ts'

/** Trains the regression and the network to predict answers, on learners who all differ. */
export const trainExperts = async (team: Team, learners: number, steps: number, say: (s: string) => void): Promise<Starter> => {
  const share = Math.ceil(learners / team.size)
  const answers = await team.all<number>((i) => ({ do: 'gather', from: 1_000_000 + i * share, count: share }))
  say(`${share * team.size} learners gave ${answers.reduce((a, b) => a + b, 0)} answers`)
  const net = new Tracer(X_SIZE, Q_SIZE, HIDDEN, 24, seeded(11)), line = new Weights(Q_SIZE)
  /* The types of question, exam-level ones and admitted guesses. Some are rare. */
  net.hush([4, ...KINDS.map((_, k) => 8 + k)], [15, ...KINDS.map((_, k) => 17 + k)])
  /* Both start out by trusting the memory model. */
  net.p.w[net.p.w.length - Q_SIZE] = 3; line.w[0] = 3
  const streams = 6
  let loss = 0, simple = 0, n = 0, known = 0
  for (let step = 0; step < steps; step++) {
    const out = await team.all<{ g: Float32Array; simple: Float32Array; loss: number; simpleLoss: number; n: number; known: number }>((i) => ({ do: 'slopes', weights: net.p.w, regression: line.w, count: streams, length: 40, seed: 100 + i }))
    for (const o of out) {
      for (let j = 0; j < net.p.g.length; j++) net.p.g[j] += o.g[j] / (streams * out.length)
      for (let j = 0; j < Q_SIZE; j++) line.g[j] += o.simple[j] / out.length
      loss += o.loss; simple += o.simpleLoss; n += o.n; known += o.known
    }
    const rate = 0.0001 + 0.0025 * 0.5 * (1 + Math.cos((Math.PI * step) / steps))
    net.p.step(rate); line.step(rate * 2)
    if ((step + 1) % Math.ceil(steps / 8) === 0) { say(`step ${step + 1}: network ${(loss / known).toFixed(4)}, regression ${(simple / known).toFixed(4)}`); loss = simple = n = known = 0 }
  }
  return { regression: line.w, network: net.p.w }
}

export interface Score { name: string; logLoss: number; brier: number; auc: number }
const score = (name: string, p: ArrayLike<number>, y: ArrayLike<number>): Score => {
  let l = 0, b = 0
  for (let i = 0; i < y.length; i++) { const q = Math.min(0.999, Math.max(0.001, p[i])); l -= Math.log(y[i] ? q : 1 - q); b += (p[i] - y[i]) ** 2 }
  /* AUC: how often a right answer got a higher chance than a wrong one. */
  const order = Array.from({ length: y.length }, (_, i) => i).sort((i, j) => p[i] - p[j])
  let right = 0, sum = 0
  for (let k = 0; k < order.length;) { let e = k; while (e < order.length && p[order[e]] === p[order[k]]) e++; for (let m = k; m < e; m++) if (y[order[m]]) { sum += (k + e - 1) / 2 + 1; right++ } k = e }
  return { name, logLoss: l / y.length, brier: b / y.length, auc: (sum - (right * (right + 1)) / 2) / (right * (y.length - right)) }
}
export const NAMES = ['memory', 'skill', 'regression', 'network', 'mix']
/** Predictions for learners nobody has seen, scored. The base rate is the share of right answers, told in advance. */
export const testExperts = async (team: Team, starter: Starter, from: number, count: number, world: 'same' | 'other', rates?: typeof LIVE): Promise<{ scores: Score[]; answers: number }> => {
  const out = await team.spread<Guesses>(parts(from, count, 5, { do: 'predict', starter, world, rates }))
  const y = out.flatMap((o) => o.y), rate = y.reduce((a, b) => a + b, 0) / y.length
  return { scores: [...NAMES.map((name, k) => score(name, out.flatMap((o) => o.p[k]), y)), score('always the average', y.map(() => rate), y)], answers: y.length }
}
export const table = (rows: Score[]) => rows.map((r) => `  ${r.name.padEnd(20)} log loss ${r.logLoss.toFixed(4)}  Brier ${r.brier.toFixed(4)}  AUC ${r.auc.toFixed(3)}`).join('\n')

import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { LIVE } from '../../src/brain/brain.ts'
import { PLAN } from '../../src/brain/coach.ts'
import { packHalf, unpackHalf } from '../../src/brain/pack.ts'
import type { Comparison, ExpertScore, Honesty, PolicyScore } from '../../src/brain/report.ts'
import { WEIGHTS } from '../../src/brain/weights.ts'
import { compare, spreadOf, trainCoach } from './drive.ts'
import type { Run } from './drive.ts'
import { table, testExperts, trainExperts } from './experts.ts'
import type { Honest } from './jobs.ts'
import { Team, parts } from './pool.ts'

/*
 * Trains the instructor on made-up learners, measures it on others, and writes src/brain/weights.ts and src/brain/report.ts.
 *
 *   node scripts/train/run.ts             trains and measures with 8 processes, see the README for how long that takes
 *   node scripts/train/run.ts --train     only trains, to look at the weights on other learners first
 *   node scripts/train/run.ts --measure   only measures the weights that are there
 *
 * The same command gives the same weights. Training uses learners 1,000,000 to 3,999,999, the measurements use others.
 */

const CORES = 8, SAME = 9_000_000, OTHER = 9_100_000, EXPERTS_FROM = 9_200_000, DRIVES_FROM = 9_300_000, WEEKS_FROM = 9_400_000
const team = new Team(new URL('./jobs.ts', import.meta.url), CORES), t0 = Date.now()
const say = (s: string) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(5)}s ${s}`)
const at = (f: string) => new URL(`../../src/brain/${f}`, import.meta.url)

let weights = { ...WEIGHTS }
if (!process.argv.includes('--measure')) {
  say('the regression and the sequence network')
  const experts = await trainExperts(team, 1200, 480, say)
  say('the coach')
  const values = await trainCoach(team, { rounds: 30, learners: 6, steps: 200, batch: 64, rate: 0.001, plan: PLAN, seed: 1 }, say)
  const packed = { regression: packHalf(experts.regression), network: packHalf(experts.network), values: packHalf(values) }
  weights = { version: createHash('sha256').update(JSON.stringify(packed)).digest('hex').slice(0, 8), ...packed }
  writeFileSync(at('weights.ts'), `/** Trained on made-up learners by scripts/train/run.ts. Do not edit by hand. */\nexport const WEIGHTS = ${JSON.stringify(weights, null, 2).replace(/"(\w+)":/g, '$1:').replaceAll('"', "'")}\n`)
  say(`weights ${weights.version}, ${Math.round((packed.regression.length + packed.network.length + packed.values.length) / 1000)} kB`)
}

if (process.argv.includes('--train')) { await team.close(); process.exit() }

/* Everything is measured with the weights exactly as they ship. */
const starter = { regression: unpackHalf(weights.regression), network: unpackHalf(weights.network) }, values = unpackHalf(weights.values)
const WAYS: Run[] = [
  ...['tests in order', 'random', 'flashcards', 'most asked first', 'weakest topic first', 'biggest gain'].map((policy) => ({ name: policy, policy })),
  { name: 'untrained coach', policy: 'network' }, { name: 'the coach', policy: 'network', weights: values }, { name: 'the coach, learning live', policy: 'network', weights: values, study: true },
]
const LEARNERS = 1000, round = (x: number, d = 3) => Number(x.toFixed(d))
const measure = async (world: 'same' | 'other', from: number): Promise<Comparison> => {
  const out = await compare(team, WAYS, from, LEARNERS, world), scores = WAYS.map((_, i) => out[i].map((r) => r.score)), last = WAYS.length - 1
  const policies = WAYS.map(({ name }, i): PolicyScore => {
    const s = spreadOf(scores[i]), a = spreadOf(scores[i].map((x, k) => x - scores[0][k])), b = spreadOf(scores[last].map((x, k) => x - scores[i][k])), p = spreadOf(out[last].map((r, k) => r.pass - out[i][k].pass))
    const three = (x: { mean: number; low: number; high: number }): [number, number, number] => [round(x.mean), round(x.low), round(x.high)]
    return { name, score: round(s.mean, 2), low: round(s.low, 2), high: round(s.high, 2), pass: round(spreadOf(out[i].map((r) => r.pass)).mean), overTests: three(a), coachAhead: three(b), coachAheadPass: three(p) }
  })
  say(`${world}, ${LEARNERS} learners who started at ${spreadOf(out[0].map((r) => r.before)).mean.toFixed(2)}`)
  for (const p of policies) console.log(`  ${p.name.padEnd(26)} ${p.score.toFixed(2)}  pass ${(p.pass * 100).toFixed(1)}%  over tests ${p.overTests.join(' / ')}  coach ahead ${p.coachAhead.join(' / ')}  pass ${p.coachAheadPass.join(' / ')}`)
  const e = await testExperts(team, starter, EXPERTS_FROM + (world === 'other' ? 50_000 : 0), 240, world, LIVE)
  console.log(table(e.scores))
  /* Is the forecast honest? On drives after some answers, and after every day of the seven-day plan. */
  const more = world === 'other' ? 50_000 : 0, sum = (rows: Honest[]): Honesty[] => [...new Set(rows.map((r) => r.after))].sort((a, b) => a - b).map((after) => {
    const g = rows.filter((r) => r.after === after), average = (f: (r: Honest) => number) => round(g.reduce((s, r) => s + f(r), 0) / g.length)
    return { after, learners: g.length, said: average((r) => r.said), true: average((r) => r.true), inside: average((r) => (r.true >= r.low && r.true <= r.high ? 1 : 0)), wide: average((r) => r.high - r.low) }
  })
  const answers = sum((await team.spread<Honest[]>(parts(DRIVES_FROM + more, LEARNERS, 10, { do: 'drives', weights: values, world, marks: [40, 100, 200, 400] }))).flat())
  const days = sum((await team.spread<Honest[]>(parts(WEEKS_FROM + more, LEARNERS, 10, { do: 'weeks', world }))).flat())
  for (const [what, rows] of [['answers', answers], ['day of the plan', days]] as const) for (const h of rows) console.log(`  after ${what} ${h.after} (${h.learners}): said ${(100 * h.said).toFixed(1)}%, true ${(100 * h.true).toFixed(1)}%, inside the range ${(100 * h.inside).toFixed(0)}%, ${(100 * h.wide).toFixed(0)} points wide`)
  return { learners: LEARNERS, before: round(spreadOf(out[0].map((r) => r.before)).mean, 2), forecast: { answers, days }, policies, answers: e.answers, experts: e.scores.map((x): ExpertScore => ({ name: x.name, logLoss: round(x.logLoss, 4), brier: round(x.brier, 4), auc: round(x.auc, 3) })) }
}
const same = await measure('same', SAME), other = await measure('other', OTHER)
await team.close()

const source = `/* Written by scripts/train/run.ts. Do not edit by hand. */

/** How learners did in the exam after practicing one way. All ways had the same learners with the same time. Intervals are 95%. */
export interface PolicyScore {
  name: string
  /** Average right answers out of 36 on test day, with its interval, and the share who pass. */
  score: number; low: number; high: number; pass: number
  /** Points more than working through the tests in order, on the same learners: average, low, high. */
  overTests: [number, number, number]
  /** Points that the coach, learning live, is ahead of this way, and the same for the share who pass. */
  coachAhead: [number, number, number]
  coachAheadPass: [number, number, number]
}
/** How well each model predicted answers of learners it had never seen. Lower is better for the first two, higher for the last. */
export interface ExpertScore { name: string; logLoss: number; brier: number; auc: number }
/** How honest the forecast was, averaged over learners, \`after\` so many answers or so many days of the plan. */
export interface Honesty {
  after: number; learners: number
  /** The chance to pass that it gave, and the true one. */
  said: number; true: number
  /** How often the truth was inside the likely range, and how wide that range was. */
  inside: number; wide: number
}
export interface Comparison {
  learners: number
  /** Score before any practice. */
  before: number
  /** On drives with the coach, by answers, and in the seven-day plan, by day. */
  forecast: { answers: Honesty[]; days: Honesty[] }
  policies: PolicyScore[]
  /** Answers that were predicted. */
  answers: number
  experts: ExpertScore[]
}

const main: Comparison = ${JSON.stringify(same)}
const other: Comparison = ${JSON.stringify(other)}

/** Measured on made-up learners, not on people. \`other\` has learners who forget by another law, guess and slip more, tire sooner and learn less from one explanation. */
export const REPORT = { date: '${new Date().toISOString().slice(0, 10)}', weights: '${weights.version}', learners: main.learners, policies: main.policies, experts: main.experts, before: main.before, answers: main.answers, forecast: main.forecast, other }
`
writeFileSync(at('report.ts'), source.replace(/"([a-zA-Z]+)":/g, '$1:').replaceAll('"', "'"))
say('done')

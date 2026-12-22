import type { Bank } from '../../bank/types.ts'
import { ALIKE, HANDBOOK_ONLY, RULE_FACTS } from '../../bank/links.ts'

/** One thing to know: a fact from the practice tests, or a handbook rule the tests skip. */
export interface Unit {
  id: string
  topic: number
  /** How often a test asks it, on average. */
  weight: number
  /** An exact number to remember, which is harder to work out. */
  number: boolean
  /** Units that are easy to mix up with this one. */
  alike: number[]
  /** Which look-alike groups it is in. */
  groups: number[]
}
export interface Course {
  topics: string[]
  units: Unit[]
  index: Map<string, number>
  /** The units behind the 36 questions of each of the 20 tests. */
  tests: number[][]
  /** Units that an answer about one of the 96 rules says something about. */
  rules: Map<string, number[]>
}

export const buildCourse = (bank: Pick<Bank, 'topics' | 'facts'>): Course => {
  const topics = bank.topics.map((t) => t.id)
  const units: Unit[] = bank.facts.map((f) => ({ id: f.id, topic: topics.indexOf(f.topic), weight: f.from.length / 20, number: f.questions.some((q) => q.kind === 'dial'), alike: [], groups: [] }))
  for (const [id, topic] of Object.entries(HANDBOOK_ONLY)) if (topics.includes(topic)) units.push({ id, topic: topics.indexOf(topic), weight: 0.2, number: false, alike: [], groups: [] })
  const index = new Map(units.map((u, i) => [u.id, i]))
  const find = (ids: string) => ids.split(' ').map((id) => index.get(id)).filter((i) => i !== undefined)
  /* Look-alikes: the hand-made groups, plus every wrong picture offered next to a right one. */
  const pairs = ALIKE.map(find)
  const shows = new Map(bank.facts.flatMap((f) => f.questions.flatMap((q) => (q.kind !== 'pick' && q.visual?.t === 'road' ? [[q.visual.id as string, f.id] as const] : []))))
  for (const f of bank.facts) for (const q of f.questions) if (q.kind === 'pick') pairs.push(find([f.id, ...q.options.slice(1).flatMap((o) => (o.t === 'road' ? [shows.get(o.id) ?? ''] : []))].join(' ')))
  pairs.forEach((group, k) => { if (group.length > 1) for (const a of new Set(group)) { units[a].groups.push(k); for (const b of group) if (a !== b && !units[a].alike.includes(b)) units[a].alike.push(b) } })
  const tests: number[][] = Array.from({ length: 20 }, () => [])
  bank.facts.forEach((f, i) => { for (const x of f.from) tests[Number(x.split('.')[0]) - 1].push(i) })
  return { topics, units, index, tests, rules: new Map([...Object.entries(RULE_FACTS).map(([r, ids]) => [r, find(ids)] as const), ...Object.keys(HANDBOOK_ONLY).map((id) => [id, find(id)] as const)]) }
}

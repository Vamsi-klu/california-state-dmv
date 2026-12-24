import type { Bank, BankTopic, Fact } from '../../bank/types.ts'
import type { Question, Visual } from '../data'
import { keepBest, shuffle, touch } from './engine'
import type { Rand, State } from './engine'

/* ---------- The bank, indexed ---------- */

export interface Loaded extends Bank {
  fact: Map<string, Fact>
  question: Map<string, { q: Question; fact: Fact }>
  /** "7.12" (test 7, question 12) to the fact it asks about. */
  item: Map<string, Fact>
  /** Facts grouped by topic id, in bank order. */
  byTopic: Map<string, Fact[]>
  /** How many of the 20 practice tests ask about each fact id. */
  askedIn: Map<string, number>
}

const askedCache = new WeakMap<Fact, number>()
const countTests = (f: Fact): number => {
  const seen = new Set<string>()
  for (const x of f.from) { const dot = x.indexOf('.'); seen.add(dot >= 0 ? x.slice(0, dot) : x) }
  return seen.size
}

export const indexBank = (b: Bank): Loaded => {
  const fact = new Map<string, Fact>()
  const question = new Map<string, { q: Question; fact: Fact }>()
  const item = new Map<string, Fact>()
  const byTopic = new Map<string, Fact[]>(b.topics.map((t) => [t.id, []]))
  const askedIn = new Map<string, number>()
  for (const f of b.facts) {
    fact.set(f.id, f)
    const count = countTests(f)
    askedIn.set(f.id, count)
    askedCache.set(f, count)
    const list = byTopic.get(f.topic)
    if (list) list.push(f); else byTopic.set(f.topic, [f])
    for (const q of f.questions) question.set(q.id, { q, fact: f })
    for (const x of f.from) item.set(x, f)
  }
  return { ...b, fact, question, item, byTopic, askedIn }
}

export const TESTS = Array.from({ length: 20 }, (_, i) => i + 1)
export const TEST_LEN = 36
export const testPage = (n: number) => `https://dmv-permit-test.com/california/practice-test-${n}.html`
/** How many of the 20 tests ask about a fact. */
export const testsAsking = (f: Fact): number => {
  let n = askedCache.get(f)
  if (n === undefined) { n = countTests(f); askedCache.set(f, n) }
  return n
}
export const factsIn = (b: Bank, topic: string): Fact[] => ('byTopic' in b ? [...((b as Loaded).byTopic.get(topic) ?? [])] : b.facts.filter((f) => f.topic === topic))
/** The picture that goes with a question. For "tap the right sign" it is the right sign. */
export const pictureOf = (q: Question): Visual | undefined => q.visual ?? (q.kind === 'pick' ? q.options[0] : undefined)

const PAGES: Record<string, string> = {
  intro: 'introduction-to-driving', roads: 'navigating-the-roads', roads2: 'navigating-the-roads-cont1',
  laws: 'laws-and-rules-of-the-road', laws2: 'laws-and-rules-of-the-road-cont1', laws3: 'laws-and-rules-of-the-road-cont2',
  safe: 'safe-driving', safe2: 'safe-driving-cont1', safe3: 'safe-driving-cont2', dui: 'alcohol-and-drugs',
  money: 'financial-responsibility-insurance-requirements-and-collisions', reg: 'vehicle-registration-requirements',
}
/** Opens DMV's web handbook at the right heading. */
export const seeLink = ([page, heading]: [string, string]): string =>
  `https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/${PAGES[page]}/#:~:text=${encodeURIComponent(heading).replace(/-/g, '%2D')}`

/* ---------- What the learner knows ---------- */

export interface Mark {
  /** Times asked, and times right. */
  n: number
  r: number
  /** The last answer was right. */
  ok: boolean
  on: string
  /** The question asked last. */
  q: string
}
export interface Drill {
  name: string
  /** A topic id, "test-7", "top", "missed" or "mix". */
  key: string
  /** Question ids. A missed one adds a second question about the same fact further on. */
  items: string[]
  /** Right or wrong, for each item answered so far. */
  marks: boolean[]
  given: string[]
  /** When it was started. */
  at?: string
}
export type Standing = 'new' | 'missed' | 'known'

export const standing = (s: State, id: string): Standing => { const m = s.bank?.[id]; return !m ? 'new' : m.ok ? 'known' : 'missed' }
export const tally = (s: State, facts: Fact[]) => {
  const t = { known: 0, missed: 0, new: 0 }
  for (const f of facts) t[standing(s, f.id)]++
  return t
}
/** Most asked first. */
const byAsked = (a: Fact, b: Fact) => testsAsking(b) - testsAsking(a) || b.from.length - a.from.length
export const mostAsked = (facts: Fact[]): Fact[] => [...facts].sort(byAsked)
export const missedFacts = (b: Bank, s: State): Fact[] => mostAsked(b.facts.filter((f) => standing(s, f.id) === 'missed'))

/* ---------- Building a drill ---------- */

/** A different wording than last time, so it tests the rule and not the sentence. */
export const pickVariant = (s: State, f: Fact, not: string[] = []): Question => {
  const last = f.questions.findIndex((q) => q.id === s.bank?.[f.id]?.q)
  const turn = f.questions.map((_, i) => f.questions[(last + 1 + i) % f.questions.length])
  return turn.find((q) => !not.includes(q.id)) ?? turn[0]
}
const drillOf = (s: State, name: string, key: string, facts: Fact[], rand: Rand): Drill =>
  ({ name, key, items: shuffle(facts, rand).map((f) => pickVariant(s, f).id), marks: [], given: [] })

/** Missed facts first, then new ones the tests ask most, then known ones not seen for the longest time. */
const byNeed = (s: State) => (a: Fact, b: Fact) => {
  const rank = { missed: 0, new: 1, known: 2 }
  const x = standing(s, a.id)
  const y = standing(s, b.id)
  return rank[x] - rank[y] || (x === 'known' ? s.bank![a.id].on.localeCompare(s.bank![b.id].on) : 0) || byAsked(a, b)
}
export const SHORT = 10

export const topicDrill = (b: Bank, s: State, t: BankTopic, size: number, rand: Rand = Math.random): Drill =>
  drillOf(s, t.name, t.id, factsIn(b, t.id).sort(byNeed(s)).slice(0, size), rand)
/** The facts that come up in the most tests, leaving out the ones already known. */
export const topDrill = (b: Bank, s: State, rand: Rand = Math.random): Drill => {
  const open = mostAsked(b.facts.filter((f) => standing(s, f.id) !== 'known'))
  return drillOf(s, 'Most asked', 'top', (open.length ? open : mostAsked(b.facts)).slice(0, SHORT), rand)
}
/** Another go at these facts. */
export const fixDrill = (s: State, facts: Fact[], rand: Rand = Math.random): Drill => drillOf(s, 'What you missed', 'missed', facts, rand)
export const missedDrill = (b: Bank, s: State, rand: Rand = Math.random): Drill => fixDrill(s, missedFacts(b, s).slice(0, 20), rand)
export const mixDrill = (b: Bank, s: State, rand: Rand = Math.random): Drill =>
  drillOf(s, 'Surprise mix', 'mix', shuffle(b.topics, rand).slice(0, SHORT).map((t) => shuffle(factsIn(b, t.id), rand).sort((x, y) => Number(standing(s, x.id) === 'known') - Number(standing(s, y.id) === 'known'))[0]), rand)
/** The 36 things one practice test asks about, in that test's order. */
export const testDrill = (b: Loaded, s: State, n: number): Drill => {
  const items: string[] = []
  for (let i = 1; i <= TEST_LEN; i++) { const f = b.item.get(`${n}.${i}`); if (f) items.push(pickVariant(s, f, items).id) }
  return { name: `Test ${n}`, key: `test-${n}`, items, marks: [], given: [] }
}
export const testNumber = (key: string): number | undefined => (key.startsWith('test-') ? Number(key.slice(5)) : undefined)

/** False for a drill saved before the questions changed. */
export const playable = (b: Loaded, d: Drill): boolean =>
  Array.isArray(d.items) && Array.isArray(d.marks) && Array.isArray(d.given) && d.items.length > 0 && d.marks.length <= d.items.length && d.items.every((id) => b.question.has(id))

/** Another round of the same thing, with the facts that need it most first. Nothing when there is nothing left to fix. */
export const againDrill = (b: Loaded, s: State, d: Drill, rand: Rand = Math.random): Drill | undefined => {
  const n = testNumber(d.key)
  if (n) return testDrill(b, s, n)
  if (d.key === 'top') return topDrill(b, s, rand)
  if (d.key === 'mix') return mixDrill(b, s, rand)
  if (d.key === 'missed') return missedFacts(b, s).length ? missedDrill(b, s, rand) : undefined
  const t = b.topics.find((x) => x.id === d.key)
  return t && topicDrill(b, s, t, Math.max(SHORT, new Set(d.items.map((id) => b.question.get(id)?.fact.id)).size), rand)
}

/* ---------- Playing it ---------- */

/** Records an answer. A miss comes back a few questions later in other words, except in a practice test. */
export const answerDrill = (b: Loaded, s: State, ok: boolean, given: string, today: string): State => {
  const d = s.drill
  const at = d ? d.marks.length : 0
  const now = d && b.question.get(d.items[at])
  if (!d || !now) return s
  const { q, fact } = now
  const old = s.bank?.[fact.id]
  const items = [...d.items]
  const first = !items.slice(0, at).some((id) => b.question.get(id)?.fact === fact)
  const asked = items.slice(at + 1).some((id) => b.question.get(id)?.fact === fact)
  if (!ok && first && !asked && testNumber(d.key) === undefined) {
    const other = fact.questions.length > 1 ? pickVariant({ ...s, bank: { ...s.bank, [fact.id]: { n: 1, r: 0, ok, on: today, q: q.id } } }, fact) : q
    items.splice(Math.min(items.length, at + 4), 0, other.id)
  }
  return {
    ...s,
    activeDates: touch(s, today),
    bank: { ...s.bank, [fact.id]: { n: (old?.n ?? 0) + 1, r: (old?.r ?? 0) + (ok ? 1 : 0), ok, on: today, q: q.id } },
    drill: { ...d, items, marks: [...d.marks, ok], given: [...d.given, given] },
  }
}

/** The score counts the first try at each question. Second tries are for learning. */
export const drillScore = (b: Loaded, d: Drill) => {
  const seen = new Set<string>()
  const retry = testNumber(d.key) === undefined
  const first: { q: Question; fact: Fact; ok: boolean; given: string }[] = []
  d.items.forEach((id, i) => {
    const x = b.question.get(id)
    if (!x || i >= d.marks.length || (retry && seen.has(x.fact.id))) return
    seen.add(x.fact.id)
    first.push({ ...x, ok: d.marks[i], given: d.given[i] })
  })
  return { right: first.filter((x) => x.ok).length, total: first.length, missed: first.filter((x) => !x.ok) }
}

/** Closes the drill. Remembering when it was started keeps another device from bringing it back. */
export const dropDrill = (s: State): State => ({ ...s, drill: undefined, ...(s.drill?.at ? { drillDone: s.drill.at } : {}) })
/** Puts a finished practice test in the results and clears the drill. */
export const endDrill = (b: Loaded, s: State, today: string): State => {
  const n = s.drill && testNumber(s.drill.key)
  const { right, total } = s.drill ? drillScore(b, s.drill) : { right: 0, total: 0 }
  return { ...dropDrill(s), ...(n ? { runs: { ...s.runs, [n]: keepBest({ on: today, right, total }, s.runs?.[n]) } } : {}) }
}

/** Plain text a learner can paste into a chat to ask for more help. */
export const missedText = (rows: { q: Question; fact: Fact; given: string }[], answer: (q: Question) => string): string =>
  [
    'I am studying for the California DMV knowledge test. Please teach me these rules with examples, then quiz me on them:',
    ...rows.map((x) => `- ${x.fact.say} (I was asked "${x.q.q}" and picked "${x.given}". The right answer is "${answer(x.q)}".)`),
  ].join('\n')

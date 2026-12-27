import { CONCEPT, QUESTION, RULES, rulesIn } from '../data'
import { ROAD_LOOK, SHAPE_LOOK } from '../data/looks'
import type { DialQ, Question, Scene, TopicId, Visual } from '../data'
import type { Drill, Mark } from './bank'
import { APP } from './version'

/* ---------- The plan: three days to learn, one to revise, four days of tests with coaching ---------- */

/** Rules are learned four at a time, then checked four at a time. On the revision day four of them share a card. */
export const BLOCK = 4
/** A sitting without rest stops. */
export const NO_STOPS = 32
export const EXAM_LEN = 36
/** DMV publishes an 80% pass mark. 80% of 36 is 28.8, so 29. */
export const EXAM_PASS = Math.ceil(EXAM_LEN * 0.8)
/** Mistakes coached in one sitting. The rest wait their turn. */
export const LESSON_CAP = 10

/** Names a stop for good, because saved progress uses it. It is not its place in the route: revision came later, so it is 8 but the fourth day. */
export type StopId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
export type DayPlan = { day: StopId; place: string; title: string } & ({ kind: 'study'; topics: TopicId[] } | { kind: 'review' } | { kind: 'test' })
/** The route, in order. */
export const DAYS: DayPlan[] = [
  { day: 1, kind: 'study', topics: ['signs', 'lanes'], title: 'Signs, signals and lanes', place: 'Redwood Coast' },
  { day: 2, kind: 'study', topics: ['yield', 'speed'], title: 'Who goes first, speed and parking', place: 'Golden Gate' },
  { day: 3, kind: 'study', topics: ['safe', 'law'], title: 'Emergencies and the law', place: 'Yosemite' },
  { day: 8, kind: 'review', title: 'Revision', place: 'Monterey' },
  { day: 4, kind: 'test', title: 'Practice test 1', place: 'Big Sur' },
  { day: 5, kind: 'test', title: 'Practice test 2', place: 'Santa Monica' },
  { day: 6, kind: 'test', title: 'Practice test 3', place: 'Joshua Tree' },
  { day: 7, kind: 'test', title: 'Final test', place: 'San Diego' },
]
/** Which day of the plan a stop is, counted from 1. */
export const dayNumber = (day: StopId): number => DAYS.findIndex((d) => d.day === day) + 1
export const planFor = (day: StopId): DayPlan => DAYS[dayNumber(day) - 1]
export const rulesForDay = (day: StopId): string[] => { const p = planFor(day); return p.kind === 'study' ? p.topics.flatMap((t) => rulesIn(t).map((r) => r.id)) : [] }

/* ---------- State ---------- */

export interface ConceptState {
  seen: number
  right: number
  wrong: number
  lastRight: boolean
  /** The study card has been read. */
  studied?: boolean
  /** It has come up in a test or practice exam. */
  tested?: boolean
  /** Set when missed. Cleared by getting a different question on the same rule right while being coached. */
  needsLesson: boolean
  missedOn?: string
  lastMissedQ?: string
  /** What was picked in that miss, so the coaching can talk about it. */
  lastGiven?: string
  /** When a repaired rule should come back in a test. */
  dueOn?: string
}

export interface Session {
  kind: 'study' | 'review' | 'test' | 'exam'
  day?: StopId
  /** The questions. A review adds them card by card. */
  items: string[]
  answers: Record<string, boolean>
  /** What was picked, in words. */
  given: Record<string, string>
  idx: number
  /** Questions between rest stops, or cards on the revision day. */
  leg: number
  /** Study and review: the rules in order, and how many cards have been read. A study card has one rule, a review card has four. */
  rules?: string[]
  learned?: number
}

export interface DayResult { on: string; right: number; total: number; missed: string[] }
export interface ExamResult { on: string; right: number; total: number; /** The most that were right in an earlier run of the same test, when that was better. */ best?: number }
/** Remembers the best of several runs of the same test next to the one that counts now. */
export const keepBest = (now: ExamResult, ...others: (ExamResult | undefined)[]): ExamResult => {
  const { best: _, ...r } = now, best = Math.max(...[now, ...others].map((x) => Math.max(x?.right ?? 0, x?.best ?? 0)))
  return best > r.right ? { ...r, best } : r
}

export interface State {
  v: 2
  /** The version of the app that saved this. */
  app: number
  testDate?: string
  reason?: string
  sound: boolean
  leg: 4 | 8 | typeof NO_STOPS
  driveAhead: boolean
  concepts: Record<string, ConceptState>
  asked: Record<string, number>
  days: Partial<Record<StopId, DayResult>>
  exams: ExamResult[]
  activeDates: string[]
  session?: Session
  /** Practice by topic: how each fact from the 20 practice tests is going, the drill in progress, and the last result of each test. */
  bank?: Record<string, Mark>
  drill?: Drill
  /** When the last finished or dropped drill was started. */
  drillDone?: string
  runs?: Record<string, ExamResult>
  /** Goes up by one on "Start over", so older progress on another device cannot bring itself back. */
  epoch?: number
  /** The learner turned off measuring how they answer. Right and wrong still count. */
  signals?: 'off'
  /** When that was last switched, so the latest choice counts on every device. */
  signalsAt?: string
  /** Has read how the instructor works. */
  met?: boolean
}

export const freshState = (): State => ({
  v: 2, app: APP, sound: true, leg: 4, driveAhead: false, concepts: {}, asked: {}, days: {}, exams: [], activeDates: [],
})

/* ---------- Dates (always the learner's local calendar) ---------- */

export const localDate = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const addDays = (iso: string, n: number): string => {
  const [y, m, d] = iso.split('-').map(Number)
  return localDate(new Date(y, m - 1, d + n))
}

export const daysBetween = (a: string, b: string): number => {
  const utc = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) }
  return Math.round((utc(b) - utc(a)) / 86_400_000)
}

export const streak = (dates: string[], today: string): number => {
  const set = new Set(dates)
  let day = set.has(today) ? today : addDays(today, -1)
  let n = 0
  while (set.has(day)) { n++; day = addDays(day, -1) }
  return n
}

/* ---------- Picking questions ---------- */

export type Rand = () => number

export const shuffle = <T,>(xs: readonly T[], rand: Rand = Math.random): T[] => {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Where a round starts to count its questions. From 1 every time, the answers would sit in the same places in every round, and places can be learned by heart. */
export const newSeed = (): number => Math.floor(Math.random() * 2 ** 31)

/** The real test is three-choice, so tests only use questions that fit that shape. */
export const fitsExam = (q: Question): boolean => q.kind === 'mc' || q.kind === 'dial'
const interactive = (q: Question): boolean => q.kind !== 'mc'

/**
 * Picks a question for a rule. Fresh questions come first, and among those the ones for the purpose:
 * hands-on or exam-level while studying, exam-level in tests and coaching. Revision leaves the exam-level ones for the tests.
 * Never repeats the one that was just missed, so a retest checks the rule and not the wording.
 */
export const pickQuestion = (s: State, concept: string, purpose: 'study' | 'review' | 'test' | 'coach', rand: Rand = Math.random): Question => {
  const all = CONCEPT.get(concept)!.questions.filter((q) => purpose !== 'test' || fitsExam(q))
  const last = s.concepts[concept]?.lastMissedQ
  const pool = all.length > 1 ? all.filter((q) => q.id !== last) : all
  /* Studying uses the hands-on questions first, which saves the exam-level ones for the tests. */
  const fit = (q: Question) => (purpose === 'review' ? (q.hard ? 2 : interactive(q) ? 0 : 1) : purpose === 'study' && interactive(q) ? 0 : q.hard ? 1 : 2)
  const score = (q: Question) => (s.asked[q.id] ?? 0) * 3 + fit(q)
  const least = Math.min(...pool.map(score))
  const best = pool.filter((q) => score(q) === least)
  return best[Math.floor(rand() * best.length)]
}

/** Rules in teaching order, and one question each. Questions are shuffled inside each block of four. */
export const buildStudy = (s: State, day: StopId, rand: Rand = Math.random): { rules: string[]; items: string[] } => {
  const rules = unread(s, day)
  const items: string[] = []
  for (let i = 0; i < rules.length; i += BLOCK) items.push(...shuffle(rules.slice(i, i + BLOCK), rand).map((id) => pickQuestion(s, id, 'study', rand).id))
  return { rules, items }
}

/** From here on a rule was right in a test already. */
const TESTED = 6
/** How much a rule needs testing. Lower comes first. */
const need = (s: State, id: string, today: string): number => {
  const c = s.concepts[id]
  if (c?.seen && (c.needsLesson || !c.lastRight)) return 0
  /* Someone who drives ahead can have the next test on the same day. */
  if (c?.dueOn && (s.driveAhead || c.dueOn <= today)) return 1
  if (!c?.seen) return 2
  const hard = CONCEPT.get(id)!.questions.filter((q) => q.hard), used = hard.filter((q) => s.asked[q.id]).length
  /* Never in a test: first the ones that were missed before, and last the ones that have no new exam-level question. */
  if (!c.tested) return c.wrong > 0 ? 3 : used < hard.length ? 4 : 5
  /* Right in a test since the last miss. The others go first now, so that one early mistake does not take their place in every test. */
  return c.wrong > 0 ? TESTED : TESTED + 1 + used
}

const TOPICS: TopicId[] = ['signs', 'lanes', 'yield', 'speed', 'safe', 'law']

/**
 * On every test here: blood alcohol, the rights of people on foot and fleeing from police, because the law puts them on every real test (California Vehicle Code 1666 and 1666.1),
 * and the sale of a vehicle, which DMV's report 196 from 2002 adds. One rule of each line comes up.
 */
export const ON_EVERY_TEST: string[][] = [['a-bac', 'a-bacwhat'], ['y-ped', 'y-people', 'y-walk', 'y-blind'], ['a-flee'], ['a-days']]
const LINES = new Set(ON_EVERY_TEST.flat())

/** One question from each line above, and at least four per topic. The others go wherever the learner is weakest, up to nine in one topic. */
export const buildTest = (s: State, today: string, rand: Rand = Math.random): string[] => {
  const ranked = (ids: string[]) => shuffle(ids, rand).map((id) => ({ id, need: need(s, id, today) })).sort((a, b) => a.need - b.need)
  const always = new Set(ON_EVERY_TEST.map((ids) => ranked(ids)[0].id))
  const lines = shuffle(TOPICS, rand).map((t) => {
    /* The other rules of those lines wait, unless they are needed now. A later test asks about the same lines again. */
    const place = (x: { id: string; need: number }) => (always.has(x.id) ? 0 : LINES.has(x.id) && x.need >= 4 ? 2 : 1)
    const first = ranked(rulesIn(t).map((r) => r.id)).sort((a, b) => place(a) - place(b))
    return { picked: first.slice(0, 4), next: first.slice(4, 9), waiting: first.slice(4).filter((x) => x.need < TESTED).length }
  })
  /* Between topics that need it equally, the one with the most rules still waiting for a test goes first. So without a miss the four tests get through nearly every rule. */
  const level = (n: number) => (n >= 4 && n < TESTED ? 4 : n)
  for (let n = 4 * TOPICS.length; n < EXAM_LEN; n++) {
    const line = lines.filter((l) => l.next.length).sort((a, b) => level(a.next[0].need) - level(b.next[0].need) || b.waiting - a.waiting)[0]
    line.picked.push(line.next.shift()!)
    line.waiting--
  }
  return shuffle(lines.flatMap((l) => l.picked), rand).map(({ id }) => pickQuestion(s, id, 'test', rand).id)
}

/** All rules for the revision day. The topic with the most misses comes first, so stopping early leaves out what is known best. */
export const buildReview = (s: State): string[] => {
  const missed = (t: TopicId) => { const all = rulesIn(t); return all.filter((r) => s.concepts[r.id]?.wrong).length / all.length }
  return [...TOPICS].sort((a, b) => missed(b) - missed(a)).flatMap((t) => rulesIn(t).map((r) => r.id))
}

/** Rules missed before today, worst first. This is the coaching that opens each day. */
export const lessonQueue = (s: State, today: string, includeToday = false): string[] =>
  Object.entries(s.concepts)
    .filter(([, c]) => c.needsLesson && (includeToday || (c.missedOn ?? '') < today))
    .sort((a, b) => b[1].wrong - a[1].wrong || (a[1].missedOn ?? '').localeCompare(b[1].missedOn ?? ''))
    .map(([id]) => id)

/** The coaching before a day starts. When driving ahead there is no tomorrow to wait for, so today's mistakes count too. */
export const openingLesson = (s: State, today: string): string[] => lessonQueue(s, today, s.driveAhead)

/* ---------- Recording ---------- */

export const touch = (s: State, today: string): string[] =>
  s.activeDates.includes(today) ? s.activeDates : [...s.activeDates, today]

const blank: ConceptState = { seen: 0, right: 0, wrong: 0, lastRight: false, needsLesson: false }

export const record = (s: State, qid: string, ok: boolean, today: string, where: 'quiz' | 'coach', given?: string): State => {
  const id = QUESTION.get(qid)!.concept
  const c = s.concepts[id] ?? blank
  const next: ConceptState = {
    ...c, seen: c.seen + 1, right: c.right + (ok ? 1 : 0), wrong: c.wrong + (ok ? 0 : 1), lastRight: ok,
  }
  if (!ok) {
    next.needsLesson = true
    next.missedOn = today
    next.lastMissedQ = qid
    next.lastGiven = given
    next.dueOn = undefined
  } else if (where === 'coach' && c.needsLesson) {
    next.needsLesson = false
    next.dueOn = addDays(today, 1)
  } else if (where === 'quiz' && c.dueOn && c.dueOn <= today) {
    next.dueOn = undefined
  }
  return {
    ...s,
    concepts: { ...s.concepts, [id]: next },
    asked: { ...s.asked, [qid]: (s.asked[qid] ?? 0) + 1 },
    activeDates: touch(s, today),
  }
}

/* ---------- Sessions ---------- */

/** Tests and practice exams give no hints. Study and review do. */
export const isTest = (ses: Pick<Session, 'kind'>): boolean => ses.kind === 'test' || ses.kind === 'exam'

export const startDay = (s: State, day: StopId, today: string, rand: Rand = Math.random): State => {
  const { kind } = planFor(day)
  if (kind === 'test') return startTest(s, today, day, rand)
  if (kind === 'review') return { ...s, session: { kind, day, rules: buildReview(s), items: [], learned: 0, answers: {}, given: {}, idx: 0, leg: s.leg } }
  const { rules, items } = buildStudy(s, day, rand)
  return { ...s, session: { kind: 'study', day, rules, items, learned: 0, answers: {}, given: {}, idx: 0, leg: s.leg } }
}
export const startTest = (s: State, today: string, day?: StopId, rand: Rand = Math.random): State => ({
  ...s, session: { kind: day ? 'test' : 'exam', day, items: buildTest(s, today, rand), answers: {}, given: {}, idx: 0, leg: EXAM_LEN },
})

/** While studying: the card to read now, or nothing when it is time for questions. */
export const studyCard = (ses: Session): { rule: string; left: number } | undefined => {
  if (ses.kind !== 'study' || !ses.rules) return undefined
  const learned = ses.learned ?? 0
  const end = Math.min((Math.floor(ses.idx / BLOCK) + 1) * BLOCK, ses.rules.length)
  return learned < end ? { rule: ses.rules[learned], left: end - learned } : undefined
}

/** The four rules on a review card. */
export const reviewRules = (ses: Session, card: number): string[] => ses.rules?.slice(card * BLOCK, (card + 1) * BLOCK) ?? []
export const reviewCards = (ses: Session): number => Math.ceil((ses.rules?.length ?? 0) / BLOCK)
/** While reviewing: the number of the card to go over now, or nothing while its questions wait and at the end. */
export const reviewCard = (ses: Session): number | undefined => {
  const card = ses.learned ?? 0
  return ses.kind === 'review' && ses.idx >= ses.items.length && card < reviewCards(ses) ? card : undefined
}
/** Everything is read and answered. */
export const sessionOver = (ses: Session): boolean => ses.idx >= ses.items.length && reviewCard(ses) === undefined

/** One thing a session showed: a rule card, a review card, or the question at this place. */
export type Shown = { rule: string } | { card: number } | { at: number }
/** Everything shown before the card or question that is up now, in that order: four cards, their four questions, the next four cards. In a review, each card and then its questions. */
export const shownBefore = (ses: Session): Shown[] => {
  if (ses.kind === 'review') return Array.from({ length: ses.learned ?? 0 }, (_, card): Shown[] => {
    const rules = reviewRules(ses, card)
    return [{ card }, ...ses.items.slice(0, ses.idx).flatMap((id, at) => (rules.includes(QUESTION.get(id)!.concept) ? [{ at }] : []))]
  }).flat()
  const out: Shown[] = [], rules = ses.rules?.slice(0, ses.learned ?? 0) ?? []
  for (let from = 0; from <= ses.idx; from += BLOCK) {
    out.push(...rules.slice(from, from + BLOCK).map((rule) => ({ rule })))
    for (let at = from; at < Math.min(from + BLOCK, ses.idx); at++) out.push({ at })
  }
  return out
}

export const markStudied = (s: State, today: string): State => {
  const ses = s.session!
  const card = studyCard(ses)
  if (!card) return s
  return {
    ...s, activeDates: touch(s, today),
    concepts: { ...s.concepts, [card.rule]: { ...(s.concepts[card.rule] ?? blank), studied: true } },
    session: { ...ses, learned: (ses.learned ?? 0) + 1 },
  }
}

/**
 * A review card was gone over. Asks about each rule the learner was not sure of, and those come first in the next tests.
 * Sure of all four? Then it asks about the one that needs it most.
 */
export const markReviewed = (s: State, unsure: string[], today: string, rand: Rand = Math.random): State => {
  const ses = s.session!, card = reviewCard(ses)
  if (card === undefined) return s
  const rules = reviewRules(ses, card), doubts = rules.filter((id) => unsure.includes(id))
  const ask = doubts.length ? doubts : shuffle(rules, rand).sort((a, b) => need(s, a, today) - need(s, b, today)).slice(0, 1)
  return {
    ...s, activeDates: touch(s, today),
    concepts: { ...s.concepts, ...Object.fromEntries(doubts.map((id) => [id, { ...(s.concepts[id] ?? blank), dueOn: addDays(today, 1) }])) },
    session: { ...ses, learned: card + 1, items: [...ses.items, ...ask.map((id) => pickQuestion(s, id, 'review', rand).id)] },
  }
}

/** With the first question after a review card: the rules on that card that get no question. */
export const alsoRead = (ses: Session): string[] | undefined => {
  if (ses.kind !== 'review' || !ses.learned || ses.idx >= ses.items.length) return undefined
  const rules = reviewRules(ses, ses.learned - 1), asked = ses.items.map((id) => QUESTION.get(id)!.concept)
  const first = asked.findIndex((id) => rules.includes(id)), rest = rules.filter((id) => !asked.includes(id))
  return ses.idx === first && rest.length ? rest : undefined
}

export const answer = (s: State, ok: boolean, today: string, given = ''): State => {
  const ses = s.session!
  const qid = ses.items[ses.idx]
  if (!qid || qid in ses.answers) return s
  const id = QUESTION.get(qid)!.concept
  /* In a review the rule was just read again, so a right answer fixes a miss the way coaching does. */
  const next = record(s, qid, ok, today, ses.kind === 'review' && s.concepts[id]?.needsLesson ? 'coach' : 'quiz', given)
  if (isTest(ses)) next.concepts[id] = { ...next.concepts[id], tested: true, ...(ok ? { dueOn: undefined } : {}) }
  return {
    ...next,
    session: { ...ses, answers: { ...ses.answers, [qid]: ok }, given: { ...ses.given, [qid]: given } },
  }
}

export const advance = (s: State): State => ({ ...s, session: { ...s.session!, idx: s.session!.idx + 1 } })

export const sessionScore = (ses: Session) => {
  const right = Object.values(ses.answers).filter(Boolean).length
  return { right, total: ses.items.length, missed: ses.items.filter((id) => ses.answers[id] === false) }
}

/** Score per topic, weakest first. */
export const topicScores = (ses: Session): { topic: TopicId; right: number; total: number }[] => {
  const m = new Map<TopicId, { topic: TopicId; right: number; total: number }>()
  for (const id of ses.items) {
    const topic = CONCEPT.get(QUESTION.get(id)!.concept)!.topic
    const row = m.get(topic) ?? { topic, right: 0, total: 0 }
    row.total++
    if (ses.answers[id]) row.right++
    m.set(topic, row)
  }
  return [...m.values()].sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total)
}

export const finishSession = (s: State, today: string): State => {
  const ses = s.session
  if (!ses) return s
  const { right, total, missed } = sessionScore(ses)
  const next: State = { ...s, session: undefined, activeDates: touch(s, today) }
  if (ses.day) {
    /* A finished study day that opened again for new rules keeps its date and adds up. */
    const was = ses.kind === 'study' ? s.days[ses.day] : undefined
    next.days = { ...s.days, [ses.day]: was ? { on: was.on, right: was.right + right, total: was.total + total, missed: [...was.missed, ...missed] } : { on: today, right, total, missed } }
  }
  if (isTest(ses)) next.exams = [...s.exams, { on: today, right, total }]
  return next
}

type Done = Pick<State, 'days' | 'concepts'>
/** Rules of a study day that have not been read yet. */
export const unread = (s: Done, day: StopId): string[] => rulesForDay(day).filter((id) => !s.concepts[id]?.studied)
/** A study day that got new rules after it was finished is open again, for just those. */
export const dayDone = (s: Done, day: StopId): boolean => !!s.days[day] && !unread(s, day).length

export type DayStatus = 'done' | 'open' | 'tomorrow' | 'later'
export const dayStatus = (s: State, day: StopId, today: string): DayStatus => {
  if (dayDone(s, day)) return 'done'
  const prev = DAYS[dayNumber(day) - 2]
  if (prev && !dayDone(s, prev.day)) return 'later'
  /* One new day at a time. A day that only got new rules does not have to wait. */
  if (!prev || s.days[day] || s.driveAhead) return 'open'
  return Object.values(s.days).every((r) => r.on < today) ? 'open' : 'tomorrow'
}

export const currentDay = (s: State): StopId => (DAYS.find((d) => !dayDone(s, d.day)) ?? DAYS[DAYS.length - 1]).day
export const tripDone = (s: State): boolean => DAYS.every((d) => dayDone(s, d.day))
/** The stop that was finished last. */
export const lastDone = (s: State): StopId | undefined => {
  const done = DAYS.filter((d) => s.days[d.day]).map((d) => ({ day: d.day, on: s.days[d.day]!.on }))
  return done.sort((a, b) => a.on.localeCompare(b.on)).at(-1)?.day
}

/* ---------- Progress ---------- */

/** Pieces of the day's postcard: one per rule studied, one per review card, or one per test question answered. */
export const pieces = (s: State, day: StopId): { shown: number; of: number } => {
  const { kind } = planFor(day)
  const of = kind === 'study' ? rulesForDay(day).length : kind === 'review' ? Math.ceil(RULES.length / BLOCK) : EXAM_LEN
  if (dayDone(s, day)) return { shown: of, of }
  if (kind === 'study') return { shown: of - unread(s, day).length, of }
  const ses = s.session?.day === day ? s.session : undefined
  return { shown: !ses ? 0 : kind === 'review' ? ses.learned ?? 0 : Object.keys(ses.answers).length, of }
}

export const solidCount = (s: State): number => RULES.filter((r) => s.concepts[r.id]?.lastRight).length
export const passed = (r: { right: number; total: number }) => r.right >= Math.ceil(r.total * 0.8)
/** Every full test, oldest first. The plan's tests and the practice exams are in `exams`, the 20 practice tests in `runs`, each with its latest score. */
const fullTests = (s: State): ExamResult[] => [...s.exams, ...Object.values(s.runs ?? {})].filter((r) => r.total > 0).sort((a, b) => a.on.localeCompare(b.on))
/** The best share of right answers in a full test. Nothing before the first one. */
const atBest = (s: State): ExamResult[] => fullTests(s).map((r) => ({ ...r, right: r.best ?? r.right }))
export const bestTest = (s: State): number | undefined => { const all = atBest(s); return all.length ? Math.max(...all.map((r) => r.right / r.total)) : undefined }
export const passedTest = (s: State): boolean => atBest(s).some(passed)

/** Plain readiness signal, based only on what has been shown in the app. */
export const readiness = (s: State): 'start' | 'building' | 'close' | 'ready' => {
  const solid = solidCount(s)
  const good = fullTests(s).slice(-2).filter((e) => e.right / e.total >= 0.9).length
  if (solid >= RULES.length * 0.9 && good >= 2) return 'ready'
  if (solid >= RULES.length * 0.7 && passedTest(s)) return 'close'
  return solid > 0 ? 'building' : 'start'
}

/* ---------- Answer choices ---------- */

export const formatValue = (n: number, unit: string): string => {
  if (unit === '%') return `${n.toFixed(2)}%`
  return `${n.toLocaleString('en-US')} ${unit}`
}

export const dialRight = (q: DialQ, v: number): boolean => Math.abs(q.answer - v) < q.step / 2

export const choicesFor = (q: Question): { text: string; ok: boolean }[] => {
  if (q.kind === 'mc') return q.a.map((text, i) => ({ text, ok: i === 0 }))
  if (q.kind === 'dial') return [q.answer, ...q.alts].map((n, i) => ({ text: formatValue(n, q.unit), ok: i === 0 })).sort((a, b) => parseFloat(a.text.replace(/,/g, '')) - parseFloat(b.text.replace(/,/g, '')))
  return []
}

/** What a tapped car, curb or person is called. */
export const targetText = (scene: Scene, id: string): string => {
  if (scene.k === 'curbs') return `The ${id} curb`
  if (scene.k === 'truck') return { seen: 'The yellow car, well ahead of the truck', left: 'The blue car, beside the truck', right: 'The red car, beside the truck', back: 'The purple car, close behind' }[id] ?? id
  if (scene.k === 'hill') return id === 'up' ? 'The car facing uphill' : 'The car facing downhill'
  if (id === 'you') return 'You go first'
  return id === 'ped' ? 'The pedestrian' : `The ${id} car`
}

/** The question that got this answer. After an update there can be another one under the same id, and then what was picked is not among its answers. */
export const askedThen = (id: string, given?: unknown): Question | undefined => {
  const q = QUESTION.get(id)
  return q?.kind === 'mc' && typeof given === 'string' && given && !q.a.includes(given) ? undefined : q
}
export const answerText = (q: Question): string => {
  switch (q.kind) {
    case 'mc': return q.a[0]
    case 'verdict': return q.legal ? 'Legal' : 'Not legal'
    case 'dial': return formatValue(q.answer, q.unit)
    case 'order': return q.steps.map((x, i) => `${i + 1}. ${x}`).join('  ')
    case 'wheels': return q.answer === 'left' ? 'Wheels left, away from the curb' : 'Wheels right'
    case 'tap': return targetText(q.scene, q.answer)
    case 'pick': return visualText(q.options[0])
  }
}

/** What a sign or shape looks like, in words that do not say what it means. */
export const visualText = (v: Visual): string => (v.t === 'road' ? ROAD_LOOK[v.id] : v.t === 'shape' ? SHAPE_LOOK[v.id] : '')

/* ---------- Loading saved progress ---------- */

type Old = Omit<State, 'v' | 'leg' | 'app'> & { v: 1 | 2; leg: number; app?: number }
const valid = (x: unknown): x is Old => {
  const s = x as Old
  return !!s && (s.v === 1 || s.v === 2) && typeof s.concepts === 'object' && !!s.concepts && typeof s.asked === 'object' && !!s.asked
    && typeof s.days === 'object' && !!s.days && Array.isArray(s.exams) && Array.isArray(s.activeDates)
}

/** The first version had one topic a day. Keep every rule already covered, and finish any study day that is fully covered. */
const upgrade = (s: Old): State => {
  if (s.v === 2) return s as State
  const concepts = Object.fromEntries(Object.entries(s.concepts).map(([id, c]) => [id, { ...c, studied: c.seen > 0 }]))
  const days: State['days'] = {}
  const on = s.activeDates[s.activeDates.length - 1] ?? localDate()
  for (const { day, kind } of DAYS) {
    const ids = rulesForDay(day)
    if (kind !== 'study' || !ids.every((id) => concepts[id]?.studied)) break
    days[day] = { on, right: ids.filter((id) => concepts[id].lastRight).length, total: ids.length, missed: [] }
  }
  return { ...s, v: 2, app: APP, leg: s.leg === 8 ? 8 : s.leg === 4 ? 4 : NO_STOPS, concepts, days, session: undefined }
}

/** Drops anything that points at a question or rule this version does not have. */
const clean = (old: Old): State => {
  const s = upgrade(old)
  const ses = s.session
  const okRules = !!ses?.rules?.length && ses.rules.every((id) => CONCEPT.has(id))
  const okSession = ses && Array.isArray(ses.items) && ses.items.every((id) => QUESTION.has(id)) && ses.idx <= ses.items.length
    && (ses.kind === 'review' ? okRules : ses.items.length > 0 && (ses.kind !== 'study' || (okRules && ses.rules!.length === ses.items.length)))
  return {
    ...freshState(), ...s, app: APP,
    concepts: Object.fromEntries(Object.entries(s.concepts).filter(([id]) => CONCEPT.has(id))),
    session: okSession ? { ...ses, given: ses.given ?? {} } : undefined,
  }
}

/** Accepts saved text or a parsed object. Returns nothing when it is not progress from this app. */
export const parseState = (raw: unknown): State | null => {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw
    return valid(v) ? clean(v) : null
  } catch { return null }
}

export const load = (key: string, store?: Pick<Storage, 'getItem'>): State => {
  try { return parseState((store ?? localStorage).getItem(key)) ?? freshState() } catch { return freshState() }
}

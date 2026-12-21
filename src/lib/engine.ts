import { CONCEPT, QUESTION, QUESTIONS, RULES, rulesIn } from '../data'
import type { DialQ, Question, TopicId } from '../data'

/* ---------- The plan ---------- */

export const DAY_LEN = 16
export const EXAM_LEN = 36
/** DMV publishes an 80% pass mark. 80% of 36 is 28.8, so 29. */
export const EXAM_PASS = Math.ceil(EXAM_LEN * 0.8)
export const MAX_REVIEW = 4
export const LESSON_CAP = 8

export type DayNo = 1 | 2 | 3 | 4 | 5 | 6 | 7
export const DAYS: { day: DayNo; topic: TopicId | 'exam'; place: string }[] = [
  { day: 1, topic: 'signs', place: 'Redwood Coast' },
  { day: 2, topic: 'lanes', place: 'Golden Gate' },
  { day: 3, topic: 'yield', place: 'Yosemite' },
  { day: 4, topic: 'speed', place: 'Big Sur' },
  { day: 5, topic: 'safe', place: 'Santa Monica' },
  { day: 6, topic: 'law', place: 'Joshua Tree' },
  { day: 7, topic: 'exam', place: 'San Diego' },
]

/* ---------- State ---------- */

export interface ConceptState {
  seen: number
  right: number
  wrong: number
  lastRight: boolean
  /** Set when missed. Cleared by getting a different question on the same rule right in a lesson. */
  needsLesson: boolean
  missedOn?: string
  lastMissedQ?: string
  /** When a repaired rule should come back in a quiz. */
  dueOn?: string
}

export interface Session {
  kind: 'day' | 'exam'
  day?: DayNo
  items: string[]
  answers: Record<string, boolean>
  idx: number
  /** Questions between rest stops. */
  leg: number
}

export interface DayResult { on: string; right: number; total: number; missed: string[] }
export interface ExamResult { on: string; right: number; total: number }

export interface State {
  v: 1
  testDate?: string
  reason?: string
  sound: boolean
  leg: 4 | 8 | 16
  driveAhead: boolean
  concepts: Record<string, ConceptState>
  asked: Record<string, number>
  days: Partial<Record<DayNo, DayResult>>
  exams: ExamResult[]
  activeDates: string[]
  session?: Session
}

export const freshState = (): State => ({
  v: 1, sound: true, leg: 4, driveAhead: false, concepts: {}, asked: {}, days: {}, exams: [], activeDates: [],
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

/** Least-asked question for a rule. Avoids the one that was just missed, so a retest checks the rule and not the wording. */
export const pickQuestion = (
  s: State, concept: string, rand: Rand = Math.random, allow: (q: Question) => boolean = () => true,
): Question => {
  const all = CONCEPT.get(concept)!.questions.filter(allow)
  const last = s.concepts[concept]?.lastMissedQ
  const pool = all.length > 1 ? all.filter((q) => q.id !== last) : all
  const least = Math.min(...pool.map((q) => s.asked[q.id] ?? 0))
  const best = pool.filter((q) => (s.asked[q.id] ?? 0) === least)
  return best[Math.floor(rand() * best.length)]
}

/** The real test is three-choice, so the exam only uses questions that fit that shape. */
export const fitsExam = (q: Question): boolean => q.kind === 'mc' || q.kind === 'dial'

export const dueReviews = (s: State, today: string): string[] =>
  Object.entries(s.concepts)
    .filter(([, c]) => !c.needsLesson && c.dueOn && c.dueOn <= today)
    .sort((a, b) => b[1].wrong - a[1].wrong)
    .map(([id]) => id)

const unseen = (s: State, ids: string[]) => ids.filter((id) => !s.concepts[id]?.seen)

/** Spread the interactive questions out, and never open with two of the same kind in a row if it can be helped. */
const mixKinds = (qs: Question[]): Question[] => {
  const left = [...qs]
  const out: Question[] = []
  while (left.length) {
    const prev = out[out.length - 1]?.kind
    const i = Math.max(0, left.findIndex((q) => q.kind !== prev))
    out.push(...left.splice(i, 1))
  }
  return out
}

export const buildDay = (s: State, day: DayNo, today: string, rand: Rand = Math.random): string[] => {
  if (day === 7) return buildExam(s, rand)
  const topic = DAYS[day - 1].topic as TopicId
  const theme = shuffle(rulesIn(topic).map((r) => r.id), rand)
  const review = dueReviews(s, today).filter((id) => !theme.includes(id)).slice(0, MAX_REVIEW)
  const ordered = [...unseen(s, theme), ...theme.filter((id) => s.concepts[id]?.seen)]
  const ids = [...review, ...ordered].slice(0, DAY_LEN)
  return mixKinds(shuffle(ids, rand).map((id) => pickQuestion(s, id, rand))).map((q) => q.id)
}

/** Six per topic. Rules never seen come first, then shaky ones, then the rest. */
export const buildExam = (s: State, rand: Rand = Math.random): string[] => {
  const topics: TopicId[] = ['signs', 'lanes', 'yield', 'speed', 'safe', 'law']
  const rank = (id: string) => {
    const c = s.concepts[id]
    if (!c?.seen) return 0
    if (c.needsLesson || !c.lastRight) return 1
    if (c.wrong > 0) return 2
    return 3
  }
  const ids = topics.flatMap((t) =>
    shuffle(rulesIn(t).map((r) => r.id), rand).sort((a, b) => rank(a) - rank(b)).slice(0, EXAM_LEN / topics.length))
  return shuffle(ids, rand).map((id) => pickQuestion(s, id, rand, fitsExam).id)
}

/** Rules missed before today, worst first. This is the lesson that opens each day. */
export const lessonQueue = (s: State, today: string, includeToday = false): string[] =>
  Object.entries(s.concepts)
    .filter(([, c]) => c.needsLesson && (includeToday || (c.missedOn ?? '') < today))
    .sort((a, b) => b[1].wrong - a[1].wrong || (a[1].missedOn ?? '').localeCompare(b[1].missedOn ?? ''))
    .map(([id]) => id)

/** The lesson before a quiz. When driving ahead there is no tomorrow to wait for, so today's mistakes count too. */
export const openingLesson = (s: State, today: string): string[] => lessonQueue(s, today, s.driveAhead)

/* ---------- Recording ---------- */

const touch = (s: State, today: string): string[] =>
  s.activeDates.includes(today) ? s.activeDates : [...s.activeDates, today]

export const record = (s: State, qid: string, ok: boolean, today: string, where: 'quiz' | 'lesson'): State => {
  const id = QUESTION.get(qid)!.concept
  const c: ConceptState = s.concepts[id] ?? { seen: 0, right: 0, wrong: 0, lastRight: false, needsLesson: false }
  const next: ConceptState = {
    ...c, seen: c.seen + 1, right: c.right + (ok ? 1 : 0), wrong: c.wrong + (ok ? 0 : 1), lastRight: ok,
  }
  if (!ok) {
    next.needsLesson = true
    next.missedOn = today
    next.lastMissedQ = qid
    next.dueOn = undefined
  } else if (where === 'lesson' && c.needsLesson) {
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

export const startSession = (s: State, kind: Session['kind'], items: string[], day?: DayNo): State => ({
  ...s, session: { kind, day, items, answers: {}, idx: 0, leg: kind === 'day' ? s.leg : items.length },
})

export const answer = (s: State, ok: boolean, today: string): State => {
  const ses = s.session!
  const qid = ses.items[ses.idx]
  if (qid in ses.answers) return s
  return { ...record(s, qid, ok, today, 'quiz'), session: { ...ses, answers: { ...ses.answers, [qid]: ok } } }
}

export const advance = (s: State): State => ({ ...s, session: { ...s.session!, idx: s.session!.idx + 1 } })

export const sessionScore = (ses: Session) => {
  const right = Object.values(ses.answers).filter(Boolean).length
  return { right, total: ses.items.length, missed: ses.items.filter((id) => ses.answers[id] === false) }
}

export const finishSession = (s: State, today: string): State => {
  const ses = s.session!
  const { right, total, missed } = sessionScore(ses)
  const next: State = { ...s, session: undefined, activeDates: touch(s, today) }
  if (ses.kind === 'day' && ses.day) next.days = { ...s.days, [ses.day]: { on: today, right, total, missed } }
  if (ses.kind === 'exam' || ses.day === 7) next.exams = [...s.exams, { on: today, right, total }]
  return next
}

export type DayStatus = 'done' | 'open' | 'tomorrow' | 'later'
export const dayStatus = (s: State, day: DayNo, today: string): DayStatus => {
  if (s.days[day]) return 'done'
  if (day === 1) return 'open'
  const prev = s.days[(day - 1) as DayNo]
  if (!prev) return 'later'
  return prev.on < today || s.driveAhead ? 'open' : 'tomorrow'
}

export const currentDay = (s: State): DayNo => (DAYS.find((d) => !s.days[d.day])?.day ?? 7)
export const tripDone = (s: State): boolean => DAYS.every((d) => s.days[d.day])

/* ---------- Progress ---------- */

export const solidCount = (s: State): number => RULES.filter((r) => s.concepts[r.id]?.lastRight).length
export const passed = (r: { right: number; total: number }) => r.right >= Math.ceil(r.total * 0.8)

/** Plain readiness signal, based only on what has been shown in the app. */
export const readiness = (s: State): 'start' | 'building' | 'close' | 'ready' => {
  const solid = solidCount(s)
  const good = s.exams.slice(-2).filter((e) => e.right / e.total >= 0.9).length
  if (solid >= RULES.length * 0.9 && good >= 2) return 'ready'
  if (solid >= RULES.length * 0.7 && s.exams.some(passed)) return 'close'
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

export const answerText = (q: Question): string => {
  switch (q.kind) {
    case 'mc': return q.a[0]
    case 'verdict': return q.legal ? 'Legal' : 'Not legal'
    case 'dial': return formatValue(q.answer, q.unit)
    case 'order': return q.steps.map((x, i) => `${i + 1}. ${x}`).join('  ')
    case 'wheels': return q.answer === 'left' ? 'Wheels left, away from the curb' : 'Wheels right'
    case 'tap': {
      const names: Record<string, string> = {
        you: 'You go first', ped: 'The pedestrian goes first', up: 'The car facing uphill', seen: 'The car well ahead of the truck',
        white: 'The white curb', green: 'The green curb', red: 'The red curb', yellow: 'The yellow curb', blue: 'The blue curb',
      }
      if (q.scene.k === 'curbs') return names[q.answer]
      if (q.answer === 'red') return 'The red car'
      if (q.answer === 'blue') return 'The blue car'
      return names[q.answer]
    }
  }
}

/* ---------- Save, load, move between devices ---------- */

const KEY = 'dmv-road-trip'

const valid = (x: unknown): x is State => {
  const s = x as State
  return !!s && s.v === 1 && typeof s.concepts === 'object' && !!s.concepts && typeof s.asked === 'object' && !!s.asked
    && typeof s.days === 'object' && !!s.days && Array.isArray(s.exams) && Array.isArray(s.activeDates)
}

/** Drops anything that points at a question or rule this version does not have. */
const clean = (s: State): State => {
  const ses = s.session
  const okSession = ses && Array.isArray(ses.items) && ses.items.length > 0 && ses.items.every((id) => QUESTION.has(id)) && ses.idx <= ses.items.length
  return {
    ...freshState(), ...s,
    concepts: Object.fromEntries(Object.entries(s.concepts).filter(([id]) => CONCEPT.has(id))),
    session: okSession ? ses : undefined,
  }
}

export const load = (store: Pick<Storage, 'getItem'> = localStorage): State => {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? 'null')
    return valid(raw) ? clean(raw) : freshState()
  } catch { return freshState() }
}

export const save = (s: State, store: Pick<Storage, 'setItem'> = localStorage): void => {
  try { store.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: progress lasts for this visit only */ }
}

export const exportCode = (s: State): string => btoa(unescape(encodeURIComponent(JSON.stringify(s))))
export const importCode = (code: string): State | null => {
  try {
    const raw = JSON.parse(decodeURIComponent(escape(atob(code.trim()))))
    return valid(raw) ? clean(raw) : null
  } catch { return null }
}

export const totalQuestions = QUESTIONS.length

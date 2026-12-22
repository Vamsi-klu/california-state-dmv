import { describe, expect, it } from 'vitest'
import { CONCEPT, QUESTION, RULES } from '../src/data'
import {
  BLOCK, DAYS, EXAM_LEN, EXAM_PASS, addDays, advance, answer, bestTest, buildStudy, buildTest, currentDay, dayStatus, daysBetween, dialRight,
  finishSession, fitsExam, freshState, lessonQueue, load, parseState, markStudied, openingLesson, passedTest, pickQuestion, pieces, readiness,
  record, rulesForDay, solidCount, startDay, startTest, streak, studyCard, topicScores, tripDone,
} from '../src/lib/engine'
import type { DayNo, State } from '../src/lib/engine'
import { mergeStates } from '../src/lib/merge'
import { reminderFile } from '../src/lib/reminders'

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const concept = (q: string) => QUESTION.get(q)!.concept

const playDay = (s: State, day: DayNo, today: string, right: (qid: string) => boolean, rand = rng(day)): State => {
  s = startDay(s, day, today, rand)
  while (s.session!.idx < s.session!.items.length) {
    while (studyCard(s.session!)) s = markStudied(s, today)
    s = advance(answer(s, right(s.session!.items[s.session!.idx]), today, 'picked'))
  }
  return finishSession(s, today)
}
const studyAll = (right: (q: string) => boolean = () => true) => {
  let s = freshState()
  for (const [d, on] of [[1, '2026-12-22'], [2, '2026-12-23'], [3, '2026-12-24']] as [DayNo, string][]) s = playDay(s, d, on, right)
  return s
}

describe('dates', () => {
  it('crosses months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15')
    expect(daysBetween('2026-12-21', '2026-12-28')).toBe(7)
  })
  it('keeps a streak alive until the day is over', () => {
    expect(streak(['2026-12-20', '2026-12-21'], '2026-12-21')).toBe(2)
    expect(streak(['2026-12-20', '2026-12-21'], '2026-12-22')).toBe(2)
    expect(streak(['2026-12-20', '2026-12-21'], '2026-12-23')).toBe(0)
  })
})

describe('three days to learn, four days of tests', () => {
  it('teaches all 96 rules in the first three days', () => {
    expect(DAYS.map((d) => d.kind)).toEqual(['study', 'study', 'study', 'test', 'test', 'test', 'test'])
    const taught = ([1, 2, 3] as DayNo[]).flatMap(rulesForDay)
    expect(taught).toHaveLength(96)
    expect(new Set(taught)).toEqual(new Set(RULES.map((r) => r.id)))
  })
  it('opens one day at a time, unless driving ahead', () => {
    let s = freshState()
    expect(dayStatus(s, 1, '2026-12-22')).toBe('open')
    expect(dayStatus(s, 2, '2026-12-22')).toBe('later')
    s = playDay(s, 1, '2026-12-22', () => true)
    expect(dayStatus(s, 2, '2026-12-22')).toBe('tomorrow')
    expect(dayStatus(s, 2, '2026-12-23')).toBe('open')
    expect(dayStatus(s, 2, '2027-01-05')).toBe('open')
    expect(dayStatus({ ...s, driveAhead: true }, 2, '2026-12-22')).toBe('open')
  })
  it('teaches four rules, then asks about exactly those four', () => {
    for (let seed = 1; seed < 20; seed++) for (const day of [1, 2, 3] as DayNo[]) {
      const { rules, items } = buildStudy(freshState(), day, rng(seed))
      expect(items).toHaveLength(32)
      for (let i = 0; i < 32; i += BLOCK) expect(new Set(items.slice(i, i + BLOCK).map(concept))).toEqual(new Set(rules.slice(i, i + BLOCK)))
    }
    let s = startDay(freshState(), 1, '2026-12-22', rng(1))
    const cards: string[] = []
    while (studyCard(s.session!)) { cards.push(studyCard(s.session!)!.rule); s = markStudied(s, '2026-12-22') }
    expect(cards).toEqual(s.session!.rules!.slice(0, BLOCK))
    for (let i = 0; i < BLOCK; i++) { expect(studyCard(s.session!)).toBeUndefined(); s = advance(answer(s, true, '2026-12-22')) }
    expect(studyCard(s.session!)?.rule).toBe(s.session!.rules![BLOCK])
  })
  it('checks study cards with hands-on or exam-level questions only', () => {
    for (let seed = 1; seed < 20; seed++) for (const id of buildStudy(freshState(), 2, rng(seed)).items) {
      const q = QUESTION.get(id)!
      expect(q.hard || q.kind !== 'mc', id).toBe(true)
    }
  })
  it('counts postcard pieces per rule and per test question', () => {
    let s = startDay(freshState(), 1, '2026-12-22', rng(1))
    s = markStudied(markStudied(s, '2026-12-22'), '2026-12-22')
    expect(pieces(s, 1)).toEqual({ shown: 2, of: 32 })
    expect(pieces(s, 4)).toEqual({ shown: 0, of: 36 })
    expect(pieces(playDay(freshState(), 1, '2026-12-22', () => false), 1)).toEqual({ shown: 32, of: 32 })
  })
})

describe('tests', () => {
  const today = '2026-12-25'
  it('has 36 different rules, at least four per topic, and passes at 80%', () => {
    expect(EXAM_PASS).toBe(29)
    for (let seed = 1; seed < 40; seed++) {
      const items = buildTest(studyAll(), today, rng(seed)).map((q) => QUESTION.get(q)!)
      expect(items).toHaveLength(EXAM_LEN)
      expect(items.every(fitsExam)).toBe(true)
      expect(new Set(items.map((q) => q.concept)).size).toBe(EXAM_LEN)
      const per: Record<string, number> = {}
      for (const q of items) per[CONCEPT.get(q.concept)!.topic] = (per[CONCEPT.get(q.concept)!.topic] ?? 0) + 1
      expect(Math.min(...Object.values(per))).toBeGreaterThanOrEqual(4)
      expect(Object.keys(per)).toHaveLength(6)
    }
  })
  it('uses only exam-level questions, with no repeats, across all four tests', () => {
    let s = studyAll()
    const asked: string[] = []
    for (const [d, on] of [[4, '2026-12-25'], [5, '2026-12-26'], [6, '2026-12-27'], [7, '2026-12-28']] as [DayNo, string][]) {
      const items = startDay(s, d, on, rng(d)).session!.items
      expect(items.filter((q) => !QUESTION.get(q)!.hard)).toEqual([])
      asked.push(...items)
      s = playDay(s, d, on, () => true)
    }
    expect(new Set(asked).size).toBe(asked.length)
    expect(new Set(asked.map(concept)).size).toBe(96)
  })
  it('always includes rules that were missed, and leans toward the weak topic', () => {
    let s = studyAll()
    const weak = RULES.filter((r) => r.topic === 'speed').slice(0, 9)
    for (const r of weak) s = record(s, r.questions[0].id, false, '2026-12-24', 'quiz')
    for (let seed = 1; seed < 20; seed++) {
      const got = new Set(buildTest(s, today, rng(seed)).map(concept))
      for (const r of weak) expect(got.has(r.id), r.id).toBe(true)
    }
  })
  it('scores by topic, weakest first', () => {
    let s = startTest(studyAll(), today, 4, rng(5))
    while (s.session!.idx < EXAM_LEN) { const q = s.session!.items[s.session!.idx]; s = advance(answer(s, CONCEPT.get(concept(q))!.topic !== 'law', today)) }
    const rows = topicScores(s.session!)
    expect(rows[0]).toMatchObject({ topic: 'law', right: 0 })
    expect(rows.reduce((n, r) => n + r.total, 0)).toBe(EXAM_LEN)
  })
})

describe('coaching from mistakes', () => {
  const today = '2026-12-22'
  const tomorrow = '2026-12-23'

  it('opens the next day with the mistake, and offers it right away too', () => {
    const s = record(freshState(), 's-stop-1', false, today, 'quiz', 'In the crosswalk')
    expect(openingLesson(s, today)).toEqual([])
    expect(lessonQueue(s, today, true)).toEqual(['s-stop'])
    expect(openingLesson(s, tomorrow)).toEqual(['s-stop'])
    expect(openingLesson({ ...s, driveAhead: true }, today)).toEqual(['s-stop'])
    expect(s.concepts['s-stop']).toMatchObject({ lastMissedQ: 's-stop-1', lastGiven: 'In the crosswalk' })
  })
  it('retests with a different question, at exam level', () => {
    for (const r of RULES) for (const q of r.questions) {
      const s = record(freshState(), q.id, false, today, 'quiz')
      for (let i = 0; i < 4; i++) {
        const next = pickQuestion(s, r.id, 'coach', rng(i))
        expect(next.id).not.toBe(q.id)
        expect(next.hard, next.id).toBe(true)
      }
    }
  })
  it('clears a rule after a right answer, then puts it in the next test', () => {
    let s = record(studyAll(), 's-stop-1', false, '2026-12-25', 'quiz')
    s = record(s, 's-stop-h1', true, '2026-12-25', 'coach')
    expect(lessonQueue(s, '2026-12-25', true)).toEqual([])
    expect(s.concepts['s-stop'].dueOn).toBe('2026-12-26')
    for (let seed = 1; seed < 20; seed++) expect(buildTest(s, '2026-12-26', rng(seed)).map(concept)).toContain('s-stop')
    s = record(s, 's-stop-h2', true, '2026-12-26', 'quiz')
    expect(s.concepts['s-stop'].dueOn).toBeUndefined()
  })
  it('keeps a rule in the queue when it is missed again', () => {
    let s = record(freshState(), 's-stop-1', false, today, 'quiz')
    s = record(s, 's-stop-2', false, tomorrow, 'coach')
    expect(openingLesson(s, '2026-12-24')).toEqual(['s-stop'])
  })
  it('does not count the same answer twice', () => {
    const s = answer(startTest(freshState(), today, 4, rng(1)), false, today)
    expect(answer(s, true, today)).toBe(s)
  })
})

describe('a whole week', () => {
  it('finishes for a learner who gets a third wrong and takes the coaching', () => {
    let s = freshState()
    let today = '2026-12-22'
    const rand = rng(77)
    for (const day of [1, 2, 3, 4, 5, 6, 7] as DayNo[]) {
      expect(currentDay(s)).toBe(day)
      expect(dayStatus(s, day, today)).toBe('open')
      s = playDay(s, day, today, () => rand() > 0.33, rand)
      for (const id of lessonQueue(s, today, true)) s = record(s, pickQuestion(s, id, 'coach', rand).id, true, today, 'coach')
      expect(openingLesson(s, addDays(today, 1))).toEqual([])
      today = addDays(today, 1)
    }
    expect(tripDone(s)).toBe(true)
    expect(s.exams).toHaveLength(4)
    expect(streak(s.activeDates, today)).toBe(7)
  })
  it('only says ready after strong results', () => {
    let s = freshState()
    expect(readiness(s)).toBe('start')
    s = studyAll()
    expect(solidCount(s)).toBe(96)
    expect(readiness(s)).toBe('building')
    expect(readiness({ ...s, exams: [{ on: 'x', right: 30, total: 36 }] })).toBe('close')
    expect(readiness({ ...s, exams: [{ on: 'x', right: 34, total: 36 }, { on: 'y', right: 35, total: 36 }] })).toBe('ready')
  })
  it('counts the practice exam, the tests of the plan and the 20 tests alike', () => {
    const s = freshState(), done = (right: number, on = '2026-12-22') => ({ on, right, total: 36 })
    expect([bestTest(s), passedTest(s)]).toEqual([undefined, false])
    expect([bestTest({ ...s, runs: { 3: done(30) } }), passedTest({ ...s, runs: { 3: done(30) } })]).toEqual([30 / 36, true])
    expect([bestTest({ ...s, exams: [done(31)], runs: { 3: done(20), 9: done(25) } }), passedTest({ ...s, exams: [done(31)] })]).toEqual([31 / 36, true])
    expect(passedTest({ ...s, exams: [done(28)], runs: { 3: done(28) } })).toBe(false)
    /* A worse run later does not take the best score away. */
    expect([bestTest({ ...s, runs: { 3: { ...done(20), best: 33 } } }), passedTest({ ...s, runs: { 3: { ...done(20), best: 33 } } })]).toEqual([33 / 36, true])
    /* A first try with nothing right is still a score. */
    expect(bestTest({ ...s, runs: { 3: done(0) } })).toBe(0)
    const all = studyAll()
    expect(readiness({ ...all, exams: [], runs: { 3: done(30) } })).toBe('close')
    expect(readiness({ ...all, exams: [done(34, '2026-12-24')], runs: { 3: done(20, '2026-12-23'), 9: done(35, '2026-12-25') } })).toBe('ready')
    expect(readiness({ ...all, exams: [done(34, '2026-12-23')], runs: { 9: done(35, '2026-12-24'), 3: done(20, '2026-12-25') } })).toBe('close')
  })
})

describe('progress from the first version', () => {
  const old = (ids: string[], extra = {}) => JSON.stringify({
    v: 1, sound: true, leg: 16, driveAhead: false, asked: {}, exams: [], activeDates: ['2026-12-21'], days: { 1: { on: '2026-12-21', right: 14, total: 16, missed: [] } },
    concepts: Object.fromEntries(ids.map((id, i) => [id, { seen: 1, right: i ? 1 : 0, wrong: i ? 0 : 1, lastRight: !!i, needsLesson: !i, missedOn: '2026-12-21', lastMissedQ: `${id}-1` }])), ...extra,
  })
  const signs = RULES.filter((r) => r.topic === 'signs').map((r) => r.id)
  it('keeps the 16 rules from the old day 1, so only the other 16 are left', () => {
    const s = load('k', { getItem: () => old(signs) })
    expect(s.v).toBe(2)
    expect(s.leg).toBe(32)
    expect(currentDay(s)).toBe(1)
    expect(buildStudy(s, 1).rules).toHaveLength(16)
    expect(pieces(s, 1)).toEqual({ shown: 16, of: 32 })
    expect(openingLesson(s, '2026-12-22')).toEqual([signs[0]])
  })
  it('marks a study day done when all of it was covered, and drops an old half-finished quiz', () => {
    const s = load('k', { getItem: () => old(rulesForDay(1), { session: { kind: 'day', day: 3, items: ['y-tee-1'], answers: {}, idx: 0, leg: 4 } }) })
    expect(s.days[1]).toMatchObject({ right: 31, total: 32 })
    expect(currentDay(s)).toBe(2)
    expect(s.session).toBeUndefined()
  })
})

describe('saving', () => {
  it('survives being saved, including accents and emoji', () => {
    const s = { ...playDay(freshState(), 1, '2026-12-22', (q) => q !== 's-stop-1'), reason: 'Día uno 🚗' }
    expect(parseState(JSON.stringify(s))).toEqual(s)
    expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })
  it('keeps a half-finished study day', () => {
    const s = markStudied(startDay(freshState(), 1, '2026-12-22'), '2026-12-22')
    expect(load('k', { getItem: () => JSON.stringify(s) })).toEqual(s)
  })
  it('rejects rubbish and starts fresh from broken storage', () => {
    for (const x of ['hello', '{"v":1}', null, 7, [], { v: 9 }]) expect(parseState(x)).toBeNull()
    expect(load('k', { getItem: () => '{bad' })).toEqual(freshState())
    expect(load('k', { getItem: () => null })).toEqual(freshState())
  })
  it('drops a half-finished test that points at a deleted question', () => {
    const s = startTest(freshState(), '2026-12-25', 4)
    s.session!.items[0] = 'gone-1'
    expect(load('k', { getItem: () => JSON.stringify(s) }).session).toBeUndefined()
  })
})

describe('two devices', () => {
  const on = '2026-12-22'
  it('keeps the work from both', () => {
    const start = playDay(freshState(), 1, on, () => true, rng(1))
    const phone = playDay(start, 2, '2026-12-23', () => true, rng(2))
    const laptop = { ...record(start, 's-stop-h1', false, '2026-12-23', 'quiz', 'x'), testDate: '2026-12-30' }
    for (const m of [mergeStates(phone, laptop), mergeStates(laptop, phone)]) {
      expect(m.days[2]).toBeDefined()
      expect(m.concepts['s-stop'].needsLesson).toBe(true)
      expect(m.concepts['y-tee'].studied).toBe(true)
      expect(m.testDate).toBe('2026-12-30')
      expect(m.activeDates).toEqual([on, '2026-12-23'])
    }
  })
  it('changes nothing when both are the same', () => {
    const s = { ...studyAll(), exams: [{ on, right: 30, total: 36 }, { on, right: 30, total: 36 }] }
    expect(mergeStates(s, structuredClone(s))).toEqual({ ...s, session: undefined })
  })
  it('keeps the longer of two half-finished sessions, and none for a finished day', () => {
    const open = startDay(freshState(), 1, on, rng(1))
    const ahead = markStudied(markStudied(open, on), on)
    expect(mergeStates(open, ahead).session?.learned).toBe(2)
    expect(mergeStates(ahead, open).session?.learned).toBe(2)
    expect(mergeStates(open, playDay(freshState(), 1, on, () => true)).session).toBeUndefined()
  })
  it('lets "start over" win over older progress', () => {
    const old = studyAll()
    const reset = { ...freshState(), epoch: 1 }
    expect(mergeStates(reset, old)).toBe(reset)
    expect(mergeStates(old, reset)).toBe(reset)
  })
})

describe('slider and reminders', () => {
  it('compares small decimals safely', () => {
    const q = QUESTION.get('a-bac-1')!
    if (q.kind !== 'dial') throw new Error('expected a slider')
    expect(dialRight(q, 0.01 * 8)).toBe(true)
    expect(dialRight(q, 0.07)).toBe(false)
  })
  it('writes one alarm per day in local time', () => {
    const f = reminderFile('2026-12-30', 3, '23:50', 'https://example.com', new Date('2026-12-21T00:00:00Z'))
    expect(f.match(/BEGIN:VALARM/g)).toHaveLength(3)
    expect(f).toContain('DTSTART:20261230T235000')
    expect(f).toContain('DTEND:20261231T000500')
    expect(f).toContain('DTSTART:20270101T235000')
  })
})

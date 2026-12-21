import { describe, expect, it } from 'vitest'
import { CONCEPT, QUESTION, RULES } from '../src/data'
import {
  DAY_LEN, EXAM_LEN, EXAM_PASS, addDays, advance, answer, buildDay, buildExam, currentDay, dayStatus, daysBetween, dialRight, dueReviews,
  exportCode, finishSession, openingLesson, fitsExam, freshState, importCode, lessonQueue, load, pickQuestion, readiness, record, solidCount, startSession, streak, tripDone,
} from '../src/lib/engine'
import type { DayNo, State } from '../src/lib/engine'
import { reminderFile } from '../src/lib/reminders'

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }

const playDay = (s: State, day: DayNo, today: string, right: (qid: string) => boolean, rand = rng(day)): State => {
  s = startSession(s, 'day', buildDay(s, day, today, rand), day)
  while (s.session!.idx < s.session!.items.length) s = advance(answer(s, right(s.session!.items[s.session!.idx]), today))
  return finishSession(s, today)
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

describe('one quiz a day', () => {
  it('opens only day 1 at first, and the next day only tomorrow', () => {
    let s = freshState()
    expect(dayStatus(s, 1, '2026-12-22')).toBe('open')
    expect(dayStatus(s, 2, '2026-12-22')).toBe('later')
    s = playDay(s, 1, '2026-12-22', () => true)
    expect(dayStatus(s, 1, '2026-12-22')).toBe('done')
    expect(dayStatus(s, 2, '2026-12-22')).toBe('tomorrow')
    expect(dayStatus(s, 2, '2026-12-23')).toBe('open')
    expect(dayStatus({ ...s, driveAhead: true }, 2, '2026-12-22')).toBe('open')
  })
  it('waits for you after missed days', () => {
    const s = playDay(freshState(), 1, '2026-12-22', () => true)
    expect(currentDay(s)).toBe(2)
    expect(dayStatus(s, 2, '2027-01-05')).toBe('open')
  })
  it('asks 16 different rules', () => {
    for (let seed = 1; seed < 40; seed++) for (const day of [1, 2, 3, 4, 5, 6] as DayNo[]) {
      const items = buildDay(freshState(), day, '2026-12-22', rng(seed))
      expect(items).toHaveLength(DAY_LEN)
      expect(new Set(items.map((q) => QUESTION.get(q)!.concept)).size).toBe(DAY_LEN)
    }
  })
})

describe('learning from mistakes', () => {
  const today = '2026-12-22'
  const tomorrow = '2026-12-23'

  it('teaches a mistake the next day, not the same day', () => {
    const s = record(freshState(), 's-stop-1', false, today, 'quiz')
    expect(lessonQueue(s, today)).toEqual([])
    expect(lessonQueue(s, today, true)).toEqual(['s-stop'])
    expect(lessonQueue(s, tomorrow)).toEqual(['s-stop'])
  })
  it('teaches today\'s mistakes before the next quiz when driving ahead', () => {
    const s = record(freshState(), 's-stop-1', false, today, 'quiz')
    expect(openingLesson(s, today)).toEqual([])
    expect(openingLesson({ ...s, driveAhead: true }, today)).toEqual(['s-stop'])
  })
  it('retests with a different question', () => {
    for (const r of RULES) for (const q of r.questions) {
      const s = record(freshState(), q.id, false, today, 'quiz')
      for (let i = 0; i < 5; i++) expect(pickQuestion(s, r.id, rng(i)).id).not.toBe(q.id)
    }
  })
  it('clears a rule after a right answer in the lesson, then brings it back a day later', () => {
    let s = record(freshState(), 's-stop-1', false, today, 'quiz')
    s = record(s, 's-stop-2', true, tomorrow, 'lesson')
    expect(lessonQueue(s, tomorrow, true)).toEqual([])
    expect(dueReviews(s, tomorrow)).toEqual([])
    expect(dueReviews(s, '2026-12-24')).toEqual(['s-stop'])
    const quiz = buildDay(s, 3, '2026-12-24', rng(3)).map((q) => QUESTION.get(q)!.concept)
    expect(quiz).toContain('s-stop')
    s = record(s, 's-stop-3', true, '2026-12-24', 'quiz')
    expect(dueReviews(s, '2026-12-30')).toEqual([])
  })
  it('keeps a rule in the lesson when it is missed again', () => {
    let s = record(freshState(), 's-stop-1', false, today, 'quiz')
    s = record(s, 's-stop-2', false, tomorrow, 'lesson')
    expect(lessonQueue(s, tomorrow, true)).toEqual(['s-stop'])
    expect(lessonQueue(s, '2026-12-24')).toEqual(['s-stop'])
  })
  it('does not count the same answer twice', () => {
    let s = startSession(freshState(), 'day', buildDay(freshState(), 1, today, rng(1)), 1)
    s = answer(s, false, today)
    const again = answer(s, true, today)
    expect(again).toBe(s)
  })
})

describe('the exam', () => {
  it('has 36 three-choice questions, six per topic, and passes at 80%', () => {
    expect(EXAM_PASS).toBe(29)
    for (let seed = 1; seed < 40; seed++) {
      const items = buildExam(freshState(), rng(seed)).map((q) => QUESTION.get(q)!)
      expect(items).toHaveLength(EXAM_LEN)
      expect(items.every(fitsExam)).toBe(true)
      expect(new Set(items.map((q) => q.concept)).size).toBe(EXAM_LEN)
      const per: Record<string, number> = {}
      for (const q of items) per[CONCEPT.get(q.concept)!.topic] = (per[CONCEPT.get(q.concept)!.topic] ?? 0) + 1
      expect(Object.values(per)).toEqual([6, 6, 6, 6, 6, 6])
    }
  })
  it('asks about weak rules first', () => {
    let s = freshState()
    for (const r of RULES) s = record(s, r.questions[0].id, true, '2026-12-22', 'quiz')
    s = record(s, 'p-hill-1', false, '2026-12-23', 'quiz')
    for (let seed = 1; seed < 20; seed++) expect(buildExam(s, rng(seed)).map((q) => QUESTION.get(q)!.concept)).toContain('p-hill')
  })
})

describe('a whole week', () => {
  it('covers every rule and finishes, for a learner who gets a third wrong', () => {
    let s = freshState()
    let today = '2026-12-22'
    const rand = rng(77)
    for (const day of [1, 2, 3, 4, 5, 6, 7] as DayNo[]) {
      for (const id of lessonQueue(s, today)) s = record(s, pickQuestion(s, id, rand).id, true, today, 'lesson')
      expect(dayStatus(s, day, today)).toBe('open')
      s = playDay(s, day, today, () => rand() > 0.33, rand)
      today = addDays(today, 1)
    }
    expect(tripDone(s)).toBe(true)
    expect(s.exams).toHaveLength(1)
    expect(streak(s.activeDates, today)).toBe(7)
    expect(RULES.filter((r) => !s.concepts[r.id]?.seen).map((r) => r.id)).toEqual([])
  })
  it('only says ready after strong results', () => {
    let s = freshState()
    expect(readiness(s)).toBe('start')
    for (const r of RULES) s = record(s, r.questions[0].id, true, '2026-12-22', 'quiz')
    expect(solidCount(s)).toBe(96)
    expect(readiness(s)).toBe('building')
    expect(readiness({ ...s, exams: [{ on: 'x', right: 30, total: 36 }] })).toBe('close')
    expect(readiness({ ...s, exams: [{ on: 'x', right: 34, total: 36 }, { on: 'y', right: 35, total: 36 }] })).toBe('ready')
  })
})

describe('saving', () => {
  it('survives a move to another device, including accents and emoji', () => {
    const s = { ...playDay(freshState(), 1, '2026-12-22', (q) => q !== 's-stop-1'), reason: 'Día uno 🚗' }
    expect(importCode(exportCode(s))).toEqual(s)
  })
  it('rejects rubbish and starts fresh from broken storage', () => {
    expect(importCode('hello')).toBeNull()
    expect(importCode(btoa('{"v":1}'))).toBeNull()
    expect(load({ getItem: () => '{bad' })).toEqual(freshState())
    expect(load({ getItem: () => null })).toEqual(freshState())
  })
  it('drops a half-finished quiz that points at a deleted question', () => {
    const s = startSession(freshState(), 'day', ['gone-1'], 1)
    expect(load({ getItem: () => JSON.stringify(s) }).session).toBeUndefined()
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
    expect(f.split('\r\n').every((l) => !l.includes('\n'))).toBe(true)
  })
})

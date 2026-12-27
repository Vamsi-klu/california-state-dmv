import { describe, expect, it } from 'vitest'
import { CONCEPT, QUESTION, RULES } from '../src/data'
import {
  BLOCK, DAYS, EXAM_LEN, EXAM_PASS, ON_EVERY_TEST, addDays, advance, alsoRead, answer, bestTest, buildStudy, buildTest, currentDay, dayDone, dayNumber, dayStatus, daysBetween, dialRight,
  finishSession, fitsExam, freshState, lastDone, lessonQueue, load, parseState, markReviewed, markStudied, openingLesson, passedTest, pickQuestion, pieces, planFor, readiness,
  record, reviewCard, reviewCards, reviewRules, rulesForDay, sessionOver, shownBefore, solidCount, startDay, startTest, streak, studyCard, topicScores, tripDone, unread,
} from '../src/lib/engine'
import type { StopId, State } from '../src/lib/engine'
import { mergeStates } from '../src/lib/merge'
import { reminderFile } from '../src/lib/reminders'
import { APP } from '../src/lib/version'

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const concept = (q: string) => QUESTION.get(q)!.concept

const playDay = (s: State, day: StopId, today: string, right: (qid: string) => boolean, rand = rng(day)): State => {
  s = startDay(s, day, today, rand)
  while (!sessionOver(s.session!)) {
    if (studyCard(s.session!)) s = markStudied(s, today)
    else if (reviewCard(s.session!) !== undefined) s = markReviewed(s, [], today, rand)
    else s = advance(answer(s, right(s.session!.items[s.session!.idx]), today, 'picked'))
  }
  return finishSession(s, today)
}
const TEST_DAYS = [[4, '2026-12-26'], [5, '2026-12-27'], [6, '2026-12-28'], [7, '2026-12-29']] as [StopId, string][]
const perDay = (day: StopId) => rulesForDay(day).length
const studyAll = (right: (q: string) => boolean = () => true) => {
  let s = freshState()
  for (const [d, on] of [[1, '2026-12-22'], [2, '2026-12-23'], [3, '2026-12-24']] as [StopId, string][]) s = playDay(s, d, on, right)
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

describe('three days to learn, one to revise, four days of tests', () => {
  it('teaches every rule in the first three days', () => {
    expect(DAYS.map((d) => d.kind)).toEqual(['study', 'study', 'study', 'review', 'test', 'test', 'test', 'test'])
    const taught = ([1, 2, 3] as StopId[]).flatMap(rulesForDay)
    expect(taught).toHaveLength(RULES.length)
    expect(new Set(taught)).toEqual(new Set(RULES.map((r) => r.id)))
  })
  it('keeps the names of the stops that progress was saved under', () => {
    /* Practice test 1 has been saved as 4 since the first week. The revision day in front of it must not change that. */
    expect(DAYS.map((d) => [d.day, d.title])).toEqual([
      [1, 'Signs, signals and lanes'], [2, 'Who goes first, speed and parking'], [3, 'Emergencies and the law'], [8, 'Revision'],
      [4, 'Practice test 1'], [5, 'Practice test 2'], [6, 'Practice test 3'], [7, 'Final test'],
    ])
    expect(DAYS.map((d) => dayNumber(d.day))).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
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
    for (let seed = 1; seed < 20; seed++) for (const day of [1, 2, 3] as StopId[]) {
      const { rules, items } = buildStudy(freshState(), day, rng(seed))
      expect(items).toHaveLength(perDay(day))
      for (let i = 0; i < items.length; i += BLOCK) expect(new Set(items.slice(i, i + BLOCK).map(concept))).toEqual(new Set(rules.slice(i, i + BLOCK)))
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
    expect(pieces(s, 1)).toEqual({ shown: 2, of: perDay(1) })
    expect(pieces(s, 4)).toEqual({ shown: 0, of: 36 })
    expect(pieces(playDay(freshState(), 1, '2026-12-22', () => false), 1)).toEqual({ shown: perDay(1), of: perDay(1) })
  })
})

describe('new rules in a day that was finished before', () => {
  const on = '2026-12-22', today = '2026-12-27'
  /** Someone who finished the study days and practice test 1 when the plan had fewer rules. */
  const before = (cut: number): State => {
    let s = studyAll()
    for (const day of [1, 2, 3] as StopId[]) for (const id of rulesForDay(day).slice(-cut)) { const { [id]: _, ...concepts } = s.concepts; s = { ...s, concepts, days: { ...s.days, [day]: { ...s.days[day]!, right: perDay(day) - cut, total: perDay(day) - cut } } } }
    return { ...s, days: { ...s.days, 4: { on: '2026-12-25', right: 30, total: 36, missed: [] } } }
  }
  it('opens the day again for just those rules', () => {
    const s = before(5)
    expect(dayDone(s, 1)).toBe(false)
    expect(unread(s, 1)).toEqual(rulesForDay(1).slice(-5))
    expect([currentDay(s), dayStatus(s, 1, today), dayStatus(s, 2, today)]).toEqual([1, 'open', 'later'])
    expect(startDay(s, 1, today, rng(1)).session!.rules).toEqual(rulesForDay(1).slice(-5))
    expect(pieces(s, 1)).toEqual({ shown: perDay(1) - 5, of: perDay(1) })
  })
  it('lets them all be done in one sitting, adds them up, and then goes on with the revision', () => {
    let s = before(5)
    for (const day of [1, 2, 3] as StopId[]) {
      expect(dayStatus(s, day, today)).toBe('open')
      s = playDay(s, day, today, (q) => concept(q) !== rulesForDay(1).at(-1))
    }
    expect(s.days[1]).toMatchObject({ on, right: perDay(1) - 1, total: perDay(1) })
    expect(s.days[1]!.missed.map(concept)).toEqual([rulesForDay(1).at(-1)])
    expect(s.days[2]).toMatchObject({ right: perDay(2), total: perDay(2) })
    expect([currentDay(s), dayStatus(s, 8, today)]).toEqual([8, 'open'])
    /* The test from before still counts, so after the revision comes practice test 2, tomorrow. */
    s = playDay(s, 8, today, () => true)
    expect([currentDay(s), dayStatus(s, 5, today), dayStatus(s, 5, addDays(today, 1)), lastDone(s)]).toEqual([5, 'tomorrow', 'open', 8])
  })
  it('does not wait for tomorrow when a test was taken today', () => {
    const s = before(5), late: State = { ...s, days: { ...s.days, 4: { ...s.days[4]!, on: today } } }
    expect(dayStatus(playDay(late, 1, today, () => true), 2, today)).toBe('open')
  })
  it('keeps the day done when nothing is new', () => expect([dayDone(studyAll(), 1), currentDay(studyAll())]).toEqual([true, 8]))
  it('keeps the last questions when another device saves something in between', () => {
    const base = before(4)
    let mine = startDay(base, 1, today, rng(1))
    while (studyCard(mine.session!)) mine = markStudied(mine, today)
    mine = advance(answer(mine, true, today))
    /* Every new rule is read, but three questions are still to come. */
    expect(dayDone(mine, 1)).toBe(true)
    for (const m of [mergeStates(mine, { ...base, reason: 'Big Sur' }), mergeStates({ ...base, reason: 'Big Sur' }, mine)]) expect(m.session).toEqual(mine.session)
    /* Once the other device has finished the day, there is nothing left to do here. */
    const finished = playDay(base, 1, today, () => true)
    for (const m of [mergeStates(mine, finished), mergeStates(finished, mine)]) expect([m.session, m.days[1]!.total]).toEqual([undefined, perDay(1)])
  })
})

describe('the revision day', () => {
  const today = '2026-12-25'
  const start = (s = studyAll()) => startDay(s, 8, today, rng(1))
  it('goes over every rule once, four on a card, with the weakest topic first', () => {
    let s = studyAll()
    for (const r of RULES.filter((x) => x.topic === 'speed').slice(0, 6)) s = record(s, r.questions[0].id, false, '2026-12-24', 'quiz')
    const ses = start(s).session!
    expect(ses).toMatchObject({ kind: 'review', day: 8, items: [], learned: 0 })
    expect([...ses.rules!].sort()).toEqual(RULES.map((r) => r.id).sort())
    expect(CONCEPT.get(ses.rules![0])!.topic).toBe('speed')
    expect(reviewCards(ses)).toBe(Math.ceil(RULES.length / BLOCK))
    expect(reviewRules(ses, 1)).toEqual(ses.rules!.slice(4, 8))
  })
  it('asks about each rule that was marked, and brings it back in the next test', () => {
    let s = start()
    const card = reviewRules(s.session!, 0), unsure = [card[2], card[0]]
    s = markReviewed(s, [...unsure, 'nonsense'], today, rng(2))
    expect(s.session!.items.map(concept)).toEqual([card[0], card[2]])
    expect(reviewCard(s.session!)).toBeUndefined()
    for (const _ of unsure) s = advance(answer(s, true, today))
    expect(reviewCard(s.session!)).toBe(1)
    for (const id of unsure) {
      expect(s.concepts[id]).toMatchObject({ dueOn: '2026-12-26', needsLesson: false })
      expect(buildTest(s, '2026-12-26', rng(3)).map(concept)).toContain(id)
    }
  })
  it('brings marked rules back on the same day for someone who drives ahead, and only once', () => {
    let s: State = { ...start(), driveAhead: true }
    const unsure = reviewRules(s.session!, 0)
    s = markReviewed(s, unsure, today, rng(2))
    for (const _ of unsure) s = advance(answer(s, true, today))
    const items = buildTest(s, today, rng(3)), first = items.find((q) => concept(q) === unsure[0])!
    expect(items.map(concept)).toEqual(expect.arrayContaining(unsure))
    s = answer({ ...s, session: { kind: 'test', day: 4, items, answers: {}, given: {}, idx: items.indexOf(first), leg: 36 } }, true, today)
    expect(s.concepts[unsure[0]]).toMatchObject({ tested: true, dueOn: undefined }); expect(s.concepts[unsure[1]].dueOn).toBe('2026-12-26')
  })
  it('asks about the shakiest rule when none was marked', () => {
    let s = studyAll()
    const weak = rulesForDay(1)[2]
    s = start(record(s, CONCEPT.get(weak)!.questions[0].id, false, '2026-12-24', 'quiz'))
    expect(reviewRules(s.session!, 0)).toContain(weak)
    expect(markReviewed(s, [], today, rng(1)).session!.items.map(concept)).toEqual([weak])
  })
  it('saves the exam-level questions for the tests', () => {
    let s = start()
    while (!sessionOver(s.session!)) s = reviewCard(s.session!) === undefined ? advance(answer(s, true, today)) : markReviewed(s, [], today, rng(4))
    expect(s.session!.items).toHaveLength(reviewCards(s.session!))
    expect(s.session!.items.filter((q) => QUESTION.get(q)!.hard)).toEqual([])
  })
  it('fixes a miss when the rule was just read again, and sends a new miss to coaching', () => {
    let s = start(record(studyAll(), 's-stop-1', false, '2026-12-24', 'quiz'))
    s = markReviewed(s, ['s-stop'], today, rng(1))
    expect(s.session!.items[0]).not.toBe('s-stop-1')
    expect(answer(s, true, today).concepts['s-stop']).toMatchObject({ needsLesson: false, dueOn: '2026-12-26' })
    expect(lessonQueue(answer(s, false, today), today, true)).toEqual(['s-stop'])
  })
  it('is not a test: no exam result, and no rule counts as tested', () => {
    const s = playDay(studyAll(), 8, today, () => false)
    expect(s.exams).toEqual([])
    expect(Object.values(s.concepts).some((c) => c.tested)).toBe(false)
    expect(s.days[8]).toMatchObject({ on: today, right: 0, total: Math.ceil(RULES.length / BLOCK) })
  })
  it('tells the instructor once which rules on a card get no question', () => {
    let s = start()
    expect(alsoRead(s.session!)).toBeUndefined()
    const [a, b, c, d] = reviewRules(s.session!, 0)
    s = markReviewed(s, [a, c], today, rng(1))
    expect(alsoRead(s.session!)).toEqual([b, d])
    s = advance(answer(s, true, today))
    expect(alsoRead(s.session!)).toBeUndefined()
    s = markReviewed(advance(answer(s, true, today)), [], today, rng(1))
    const asked = concept(s.session!.items[2])
    expect(alsoRead(s.session!)).toEqual(reviewRules(s.session!, 1).filter((id) => id !== asked))
    s = markReviewed(advance(answer(s, true, today)), reviewRules(s.session!, 2), today, rng(1))
    expect(alsoRead(s.session!)).toBeUndefined()
    /* On study days every rule gets its own question. */
    expect(alsoRead({ ...s.session!, kind: 'study' })).toBeUndefined()
  })
  it('shows each card and its questions again with "Back", and counts cards for the postcard', () => {
    let s = start()
    s = markReviewed(s, reviewRules(s.session!, 0).slice(0, 2), today, rng(1))
    expect(shownBefore(s.session!)).toEqual([{ card: 0 }])
    s = advance(answer(s, true, today))
    expect(shownBefore(s.session!)).toEqual([{ card: 0 }, { at: 0 }])
    s = markReviewed(advance(answer(s, true, today)), [], today, rng(1))
    expect(shownBefore(s.session!)).toEqual([{ card: 0 }, { at: 0 }, { at: 1 }, { card: 1 }])
    expect(pieces(s, 8)).toEqual({ shown: 2, of: Math.ceil(RULES.length / BLOCK) })
  })
  it('survives a reload, also before the first card', () => {
    for (const s of [start(), markReviewed(start(), [], today, rng(1))]) expect(parseState(JSON.stringify(s))).toEqual(s)
    const gone = start()
    gone.session!.rules![3] = 'gone'
    expect(parseState(JSON.stringify(gone))!.session).toBeUndefined()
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
  it('always asks about the four things that are on every real test', () => {
    for (let seed = 1; seed < 40; seed++) for (const s of [freshState(), studyAll()]) {
      const got = new Set(buildTest(s, today, rng(seed)).map(concept))
      for (const line of ON_EVERY_TEST) expect(line.some((id) => got.has(id)), line.join()).toBe(true)
    }
  })
  it('uses only exam-level questions, with no repeats, across all four tests', () => {
    const learner = studyAll(), reached = new Set<string>()
    for (let seed = 1; seed <= 12; seed++) {
      let s = playDay(learner, 8, '2026-12-25', () => true, rng(seed))
      const asked: string[] = []
      for (const [d, on] of TEST_DAYS) {
        const items = startDay(s, d, on, rng(100 * seed + d)).session!.items
        expect(items.filter((q) => !QUESTION.get(q)!.hard)).toEqual([])
        asked.push(...items)
        s = playDay(s, d, on, () => true, rng(100 * seed + d))
      }
      expect(new Set(asked).size).toBe(asked.length)
      /* The four things that are on every test take 16 places for 8 rules. Everything else comes up once. */
      expect(new Set(asked.map(concept)).size, `seed ${seed}`).toBe(asked.length - 8)
      for (const q of asked) reached.add(concept(q))
    }
    /* Each plan leaves out eight rules, never always the same ones. */
    expect(RULES.map((r) => r.id).filter((id) => !reached.has(id))).toEqual([])
  })
  it('lets a mistake that is fixed go to the back, behind the rules that no test has asked about', () => {
    let s = record(studyAll(), 'd-fog-1', false, '2026-12-24', 'quiz')
    const inTest = (s: State, on: string) => { const got = Array.from({ length: 12 }, (_, i) => buildTest(s, on, rng(i + 1)).map(concept).includes('d-fog')).filter(Boolean).length; return got === 12 ? 'always' : got === 0 ? 'never' : 'sometimes' }
    s = record(s, 'd-fog-h1', true, '2026-12-24', 'coach')
    expect(inTest(s, today)).toBe('always')
    /* Right in a test. The other rules of the topic have not been in one yet, so they are next. */
    s = { ...s, session: { kind: 'test', day: 4, items: ['d-fog-h2'], answers: {}, given: {}, idx: 0, leg: EXAM_LEN } }
    s = { ...answer(s, true, today), session: undefined }
    expect(inTest(s, '2026-12-26')).toBe('never')
    /* Missed again, it is first again. */
    expect(inTest(record(s, 'd-fog-2', false, '2026-12-26', 'quiz'), '2026-12-27')).toBe('always')
  })
  it('stays at exam level and reaches most rules when a fifth goes wrong', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const dice = rng(900 + seed), right = () => dice() > 0.2
      let s = freshState(), today = '2026-12-21'
      const asked: string[] = []
      for (const { day } of DAYS) {
        today = addDays(today, 1)
        for (const id of openingLesson(s, today)) s = record(s, pickQuestion(s, id, 'coach', dice).id, true, today, 'coach')
        const before = s.asked
        s = playDay(s, day, today, right, dice)
        if (planFor(day).kind === 'test') for (const [q, n] of Object.entries(s.asked)) if (n > (before[q] ?? 0)) asked.push(q)
      }
      expect(asked.filter((q) => QUESTION.get(q)!.hard).length / asked.length, `seed ${seed}`).toBeGreaterThan(0.7)
      expect(new Set(asked.map(concept)).size, `seed ${seed}`).toBeGreaterThan(105)
    }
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
    for (const { day } of DAYS) {
      expect(currentDay(s)).toBe(day)
      expect(dayStatus(s, day, today)).toBe('open')
      s = playDay(s, day, today, () => rand() > 0.33, rand)
      for (const id of lessonQueue(s, today, true)) s = record(s, pickQuestion(s, id, 'coach', rand).id, true, today, 'coach')
      expect(openingLesson(s, addDays(today, 1))).toEqual([])
      today = addDays(today, 1)
    }
    expect(tripDone(s)).toBe(true)
    expect(s.exams).toHaveLength(4)
    expect(streak(s.activeDates, today)).toBe(8)
  })
  it('only says ready after strong results', () => {
    let s = freshState()
    expect(readiness(s)).toBe('start')
    s = studyAll()
    expect(solidCount(s)).toBe(RULES.length)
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
  it('keeps the 16 rules from the old day 1, so only the others are left', () => {
    const s = load('k', { getItem: () => old(signs.slice(0, 16)) })
    expect(s.v).toBe(2)
    expect(s.leg).toBe(32)
    expect(currentDay(s)).toBe(1)
    expect(buildStudy(s, 1).rules).toHaveLength(perDay(1) - 16)
    expect(pieces(s, 1)).toEqual({ shown: 16, of: perDay(1) })
    expect(openingLesson(s, '2026-12-22')).toEqual([signs[0]])
  })
  it('marks a study day done when all of it was covered, and drops an old half-finished quiz', () => {
    const s = load('k', { getItem: () => old(rulesForDay(1), { session: { kind: 'day', day: 3, items: ['y-tee-1'], answers: {}, idx: 0, leg: 4 } }) })
    expect(s.days[1]).toMatchObject({ right: perDay(1) - 1, total: perDay(1) })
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
  it('says which version of the app saved it', () => {
    const { app: _, ...old } = freshState()
    expect(parseState(old)!.app).toBe(APP); expect(parseState({ ...old, app: APP - 1 })!.app).toBe(APP)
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
  it('counts the four rules on every revision card', () => {
    let exam = startTest(studyAll(), on, undefined, rng(1)), review = startDay(studyAll(), 8, on, rng(1))
    for (let i = 0; i < 20; i++) exam = advance(answer(exam, true, on))
    for (let i = 0; i < 10; i++) review = advance(answer(markReviewed(review, [], on, rng(i)), true, on))
    /* Ten cards are forty rules, more than twenty answers of a practice exam that was left open on the other device. */
    expect(mergeStates(exam, review).session).toEqual(review.session)
    expect(mergeStates(review, exam).session).toEqual(review.session)
  })
  it('keeps a study day that is open again for new rules, and the result that covers more of it', () => {
    const { [rulesForDay(1).at(-1)!]: _, ...concepts } = studyAll().concepts, some = perDay(1) - 1
    const old = { ...studyAll(), concepts, days: { 1: { on, right: some, total: some, missed: [] } } }
    const open = startDay(old, 1, '2026-12-27', rng(1)), done = playDay(old, 1, '2026-12-27', () => true)
    expect(mergeStates(open, old).session?.rules).toEqual([rulesForDay(1).at(-1)])
    for (const m of [mergeStates(open, done), mergeStates(done, open)]) {
      expect(m.session).toBeUndefined()
      expect(m.days[1]).toEqual({ on, right: perDay(1), total: perDay(1), missed: [] })
      expect(dayDone(m, 1)).toBe(true)
    }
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

import { Brain, DAY } from '../../src/brain/brain.ts'
import type { Answer, Forecast, Kind } from '../../src/brain/brain.ts'
import { Coach } from '../../src/brain/coach.ts'
import type { Course } from '../../src/brain/course.ts'
import { seeded } from '../../src/brain/rand.ts'
import { Learner, anyQuestion } from '../../src/brain/sim.ts'
import type { World } from '../../src/brain/sim.ts'
import type { Question } from '../../src/data/index.ts'
import type { DayNo } from '../../src/lib/engine.ts'
import type { App } from './app.ts'

/** What the instructor said after one day of the plan, and what was true. */
export interface Look { day: number; answers: number; said: Forecast; true: { score: number; pass: number } }
export interface On {
  world?: World
  brain?: Brain
  answer?: (a: Answer, b: Brain, who: Learner, test: number) => void
  /** Leaves `shown` out, as when the learner paused the measuring, or `taught` as well, as before they existed. */
  hide?: 'shown' | 'both'
  /** Minutes of driving after each day of the plan, with strategies picked at random. For training. */
  drive?: number
}

const START = Date.UTC(2027, 0, 4, 16), MINUTE = 60_000, NEED = 29
/** Which fact of its rule a question is about: always the same one for the same question. */
const spot = (id: string, n: number) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % n }
const letters = (q: Question) => q.q.length + (q.kind === 'mc' ? q.a.join('').length : q.kind === 'order' ? q.steps.join('').length : 0)

/**
 * One made-up learner does the seven-day plan: three days of cards and questions, then four tests, with the coaching for every mistake.
 * The app's own engine decides what comes when. The exam is the day after.
 */
export const week = ({ engine: E, data }: App, course: Course, seed: number, on: On = {}): Look[] => {
  const who = new Learner(course, seeded(seed), on.world), r = seeded(seed ^ 0x3c6ef372), brain = on.brain ?? new Brain(course, undefined, true), test = START + 7 * DAY
  /* People differ in how long they read a card, and in whether they go over the mistakes right away or the next day. */
  const reading = 8000 + 12_000 * r(), atOnce = r() < 0.7, looks: Look[] = [], cards = new Map<string, number>()
  const driver = on.drive ? new Coach(brain, undefined, seeded(seed ^ 0x51ed270b)) : undefined
  let state = E.freshState(), at = START, today = ''

  const read = (rule: string) => { at += reading * (0.7 + 0.6 * r()); who.read(course.rules.get(rule) ?? [], at); cards.set(rule, at) }
  const ask = (q: Question, where: 'study' | 'test' | 'exam' | 'coaching'): boolean => {
    at += 600
    const units = course.rules.get(q.concept)!, silent = where !== 'study' && where !== 'coaching', kind: Kind = silent && q.kind === 'dial' ? 'mc' : q.kind
    const card = cards.get(q.concept), shown = where === 'coaching' ? 0 : card === undefined ? undefined : Math.round((at - card) / 1000), taught = shown === undefined ? where === 'study' : shown < 1800
    const got = { ...who.answer(units[spot(q.id, units.length)], kind, letters(q), at, false, { hard: q.hard, silent }), guessed: false }
    at += got.ms
    const a: Answer = { at, about: q.concept, q: q.id, kind, hard: !!q.hard, chars: letters(q), hour: (new Date(at).getUTCHours() + 16) % 24, silent, ...got, ...(silent ? { dwell: undefined } : {}), ...(on.hide === 'both' ? {} : { taught }), ...(on.hide || shown === undefined ? {} : { shown }) }
    brain.observe(a, test)
    on.answer?.(a, brain, who, test)
    at += got.dwell + 800
    return got.ok
  }
  /** Card, then a new question. A second miss comes back at the end, up to three tries. */
  const coach = (rules: string[]) => {
    const list = rules.slice(0, E.LESSON_CAP).map((id) => ({ id, tries: 0 }))
    for (let c = list.shift(); c; c = list.shift()) {
      read(c.id)
      const q = E.pickQuestion(state, c.id, 'coach', r), ok = ask(q, 'coaching')
      state = E.record(state, q.id, ok, today, 'coach', '')
      if (!ok && c.tries < 2) list.push({ id: c.id, tries: c.tries + 1 })
    }
  }

  for (let day = 1; day <= 7; day++) {
    today = E.addDays('2027-01-04', day - 1)
    at = START + (day - 1) * DAY + 120 * MINUTE * r()
    who.sit(at)
    coach(E.openingLesson(state, today))
    state = E.startDay(state, day as DayNo, today, r)
    for (let ses = state.session!; ses.idx < ses.items.length; ses = state.session!) {
      const card = E.studyCard(ses)
      if (card) { read(card.rule); state = E.markStudied(state, today); continue }
      state = E.advance(E.answer(state, ask(data.QUESTION.get(ses.items[ses.idx])!, ses.kind), today, ''))
    }
    state = E.finishSession(state, today)
    if (atOnce) coach(E.lessonQueue(state, today, true))
    for (const end = at + (on.drive ?? 0) * MINUTE; driver && at < end;) {
      const d = driver.decide(at, test, 1)!, { kind, hard, chars } = anyQuestion(r), taught = d.move === 3
      if (taught) at += 6000
      const got = who.answer(d.unit, kind, chars, at, taught, { hard })
      at += got.ms
      const a: Answer = { at, about: course.units[d.unit].id, q: '', kind, hard, chars, hour: (new Date(at).getUTCHours() + 16) % 24, ...got, move: d.move, taught, ...(taught ? { shown: 0 } : {}) }
      brain.observe(a, test)
      on.answer?.(a, brain, who, test)
      at += got.dwell + 800
    }
    looks.push({ day, answers: brain.n, said: brain.exam(test, NEED), true: who.exam(test, NEED) })
  }
  return looks
}

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { BANK } from '../bank/index.ts'
import { Brain, DAY, EXPERTS } from '../src/brain/brain.ts'
import { MOVES } from '../src/brain/coach.ts'
import { freshHabits } from '../src/brain/habits.ts'
import type { Tally } from '../src/brain/habits.ts'
import { newMind } from '../src/brain/mind.ts'
import type { Point } from '../src/brain/mind.ts'
import { seeded } from '../src/brain/rand.ts'
import { REPORT } from '../src/brain/report.ts'
import { WEIGHTS } from '../src/brain/weights.ts'
import { EXAM_LEN, EXAM_PASS, freshState, localDate } from '../src/lib/engine'
import type { Instructor } from '../src/lib/instructor'
import type { Signal } from '../src/lib/signals'
import { Dashboard } from '../src/screens/Dashboard'
import type { DashboardProps } from '../src/screens/Dashboard'
import { demoBank, simulate } from '../src/ui/charts/demo'
import type { DemoLearner } from '../src/ui/charts/demo'
import { ago, between, count, pct, points, time, two } from '../src/lib/say'
import { ENOUGH, GROUPS, beforeToday, bestScore, dayStarts, difference, fading, habitReport, modelReport, nextSteps, openPoints, passesToExpect, reaches, saidAndCame, strategies, topicRows, traits, tryout } from '../src/ui/charts/insight'
import { FIELD_NAMES, everything, noticed } from '../src/ui/charts/signalText'
import { EXPERT_TEXT, HABIT_TEXT, KIND_TEXT, LASTS_TEXT, MOVE_TEXT } from '../src/ui/charts/words'

const now = Date.now()
const test = now + 4 * DAY
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
let some: DemoLearner, many: DemoLearner
beforeAll(() => { some = simulate(12, now, test); many = simulate(120, now, test) }, 60_000)

describe('numbers in words', () => {
  it('never promises 0 or 100 percent', () => {
    expect([0, 0.004, 0.5, 0.996, 1].map(pct)).toEqual(['under 1%', 'under 1%', '50%', 'over 99%', 'over 99%'])
    expect(between(0, 0.53)).toBe('up to 53%')
    expect(between(0.2, 0.4)).toBe('between 20% and 40%')
    expect(between(0.9, 1)).toBe('90% or more')
    expect(between(0.401, 0.404)).toBe('about 40%')
  })
  it('judges a score by the number that is shown', () => expect([28.94, 28.96, 29, 30].map(reaches)).toEqual([false, true, true, true]))
  it('counts the passes to expect from the chances, not from the scores', () => {
    const tests = Array.from({ length: 20 }, (_, i) => ({ score: 30, pass: 0.73 + (0.16 * i) / 19 }))
    expect(passesToExpect(tests)).toBe(16)
    expect(passesToExpect(tests.map(() => ({ pass: 0.02 })))).toBe(0)
    expect(passesToExpect(tests.map(() => ({ pass: 0.99 })))).toBe(20)
  })
  it('uses the right word for one and many', () => {
    expect([count(1, 'answer'), count(2, 'answer'), count(1200, 'answer')]).toEqual(['1 answer', '2 answers', '1,200 answers'])
    expect([points(0.01), points(1), points(2.24)]).toEqual(['under 0.1 points', '1.0 point', '2.2 points'])
  })
  it('writes times and small numbers', () => {
    expect([time(300), time(4200), time(42_000), time(180_000), time(3 * DAY)]).toEqual(['under a second', '4.2 seconds', '42 seconds', '3 minutes', '3 days'])
    expect([ago(4000), ago(61_000)]).toEqual(['just now', '60 seconds ago'])
    expect([two(-0.001), two(-0.2), two(1)]).toEqual(['0.00', '-0.20', '1.00'])
  })
})

describe('the chance to pass over time', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()
  const point = (day: number, hour: number, pass: number): Point => ({ at: at(day, hour), n: 1, pass, low: 0, high: 1, score: 20 })
  it('compares with the last answer before today', () => {
    expect(beforeToday([point(20, 9, 0.2), point(21, 9, 0.3), point(22, 9, 0.5)], at(22, 12))).toEqual({ pass: 0.3, first: false })
    expect(beforeToday([point(22, 9, 0.2), point(22, 10, 0.5)], at(22, 12))).toEqual({ pass: 0.2, first: true })
    expect(beforeToday([point(22, 9, 0.2)], at(22, 12))).toBeUndefined()
    expect(beforeToday([], at(22, 12))).toBeUndefined()
  })
  it('marks where each day begins', () => expect(dayStarts([point(20, 9, 0), point(20, 11, 0), point(22, 9, 0)]).map((d) => d.i)).toEqual([0, 2]))
})

describe('where the points are', () => {
  it('adds up to what the expected score is missing', () => {
    for (const m of [newMind(demoBank), some.mind, many.mind]) {
      const { score } = m.brain.exam(test, EXAM_PASS), best = bestScore(m)
      expect(best).toBeGreaterThan(EXAM_LEN * 0.88)
      expect(best).toBeLessThan(EXAM_LEN)
      expect(score + total(openPoints(m, test, score))).toBeCloseTo(best, 6)
    }
  })
  it('matches a full lite Brain exam bit-for-bit in bestScore across care values', () => {
    for (const m of [newMind(demoBank), some.mind, many.mind]) {
      for (const care of [m.brain.care, { mean: -1.5, v: 0.04 }, { mean: 0, v: 0.25 }, { mean: 1.5, v: 0.09 }]) {
        const probe = newMind(demoBank)
        probe.brain.care = care
        const ref = new Brain(m.course, undefined, true)
        ref.ability = { mean: 40, v: 0 }
        ref.care = care
        expect(Math.abs(bestScore(probe) - ref.exam(0, EXAM_PASS).score)).toBeLessThan(1e-12)
      }
    }
  })
  it('reuses precomputed openPoints identically in nextSteps and topicRows', () => {
    const { score } = many.mind.brain.exam(test, EXAM_PASS)
    const open = openPoints(many.mind, test, score)
    expect(nextSteps(many.mind, test, score, open)).toEqual(nextSteps(many.mind, test, score))
    expect(topicRows(many.mind, test, score, open)).toEqual(topicRows(many.mind, test, score))
  })
  it('sorts the next steps and topics by points', () => {
    const { score } = many.mind.brain.exam(test, EXAM_PASS), open = openPoints(many.mind, test, score), steps = nextSteps(many.mind, test, score), rows = topicRows(many.mind, test, score)
    expect(steps.map((s) => s.open)).toEqual(steps.map((s) => s.open).sort((a, b) => b - a))
    expect(steps.find((s) => s.kind === 'new')!.count).toBe(open.filter((x, i) => x > 0 && !many.mind.brain.traces[i]).length)
    expect(rows).toHaveLength(18)
    expect(total(rows.map((r) => r.open))).toBeCloseTo(total(open), 6)
    expect(rows.every((r, i) => r.seen <= r.of && (!i || r.open <= rows[i - 1].open))).toBe(true)
  })
  it('only offers what is new before the first answer', () => expect(nextSteps(newMind(demoBank), test, 23).map((s) => s.kind)).toEqual(['new']))
  it('warns about things that are known now and not later', () => {
    const f = fading(many.mind, now, test)
    expect(f.length).toBeGreaterThan(0)
    for (const x of f) { expect(x.now).toBeGreaterThanOrEqual(0.7); expect(x.later).toBeLessThan(x.now) }
  })
})

describe('habits', () => {
  const tally = (n: number, right: number, expected: number): Tally => ({ n, ok: n * right, p: n * expected })
  it('waits for enough answers of two kinds', () => {
    const h = freshHabits()
    h.speed = [tally(ENOUGH - 1, 0, 0.7), tally(300, 0.7, 0.7), tally(0, 0, 0)]
    expect(habitReport(h).early).toEqual(GROUPS)
  })
  it('tells a clear difference once, with its direction', () => {
    const h = freshHabits()
    h.speed = [tally(60, 0.4, 0.7), tally(200, 0.75, 0.7), tally(60, 0.7, 0.7)]
    const r = habitReport(h)
    expect(r.found.map((f) => [f.group, f.bucket])).toEqual([['speed', 0]])
    expect(r.found[0].diff).toBeLessThan(0)
    expect(r.found[0].high).toBeLessThan(0)
  })
  it('tells a change of mind from its own side', () => {
    const h = freshHabits()
    h.change = [tally(400, 0.8, 0.7), tally(60, 0.3, 0.7)]
    expect(habitReport(h).found.map((f) => f.bucket)).toEqual([1])
  })
  it('does not blame a habit when the models are too hopeful everywhere', () => {
    const h = freshHabits()
    h.place = [0, 1, 2, 3].map(() => tally(100, 0.5, 0.8))
    expect(habitReport(h)).toMatchObject({ found: [], same: ['place'] })
    expect(difference(h.place[0], h.place.slice(1))!.diff).toBeCloseTo(0, 9)
  })
  it('rarely finds something in pure chance', () => {
    const r = seeded(5)
    let wrong = 0
    for (let k = 0; k < 1000; k++) {
      const h = freshHabits()
      for (const g of GROUPS) for (const t of h[g]) for (let i = 0; i < 60; i++) { const p = 0.45 + 0.5 * r(); t.n++; t.p += p; if (r() < p) t.ok++ }
      if (habitReport(h).found.length) wrong++
    }
    expect(wrong / 1000).toBeLessThan(0.07)
  })
})

describe('how the learner compares', () => {
  it('knows nothing special at the start', () => {
    const t = traits(newMind(demoBank).brain)
    expect([t.pace.known, t.keep.known, t.stick.known]).toEqual([false, false, false])
    expect([t.pace.value, t.keep.lasts]).toEqual([1, 'same'])
    expect(t.stick.value).toBeCloseTo(t.usual, 6)
    expect(t.stick.low).toBeLessThan(t.usual)
  })
  it('learns the pace first', () => expect(traits(many.mind.brain).pace.known).toBe(true))
  it('says in which direction memories differ once that is clear', () => {
    const { brain } = newMind(demoBank)
    const lasts = [[0.5, 0.01], [-0.5, 0.01], [0.5, 0.1], [-0.5, 0.1]].map(([mean, v]) => { brain.keep = { mean, v }; return traits(brain).keep.lasts })
    expect(lasts).toEqual(['longer', 'shorter', 'same', 'same'])
  })
})

describe('strategies', () => {
  it('shows all eight without counting as a turn', () => {
    const used = [...many.mind.coach.used], s = strategies(many.mind, now, test)
    expect(s.rows.map((r) => r.move)).toEqual([...MOVES])
    expect(many.mind.coach.used).toEqual(used)
    expect(s.rows.find((r) => r.move === s.pick)!.value).toBe(Math.max(...s.rows.filter((r) => r.open).map((r) => r.value)))
    expect(s.layers[s.layers.length - 1]).toHaveLength(MOVES.length)
  })
  it('is only sure when the range that is shown leaves out zero', () => {
    const m = newMind(demoBank)
    m.coach.effects[0] = { g: { mean: 0.2, v: 0.0025 }, n: 30 }
    m.coach.effects[1] = { g: { mean: 0.2, v: 0.0025 }, n: 3 }
    m.coach.effects[2] = { g: { mean: -0.1, v: 0.0025 }, n: 30 }
    expect(strategies(m, now, test).rows.map((r) => r.sure)).toEqual([true, false, false, false, false, false, false, false])
    for (const r of strategies(many.mind, now, test).rows) if (r.sure) expect(r.effect.low > 0 || r.effect.high < 0).toBe(true)
  })
})

describe('how well the models know the learner', () => {
  it('compares nothing before there is something to compare', () => {
    expect(modelReport(newMind(demoBank).brain)).toMatchObject({ n: 0, joint: 0 })
    expect(saidAndCame(newMind(demoBank).brain)).toEqual([])
  })
  it('gives shares that add up', () => expect(total(modelReport(many.mind.brain).rows.map((r) => r.share))).toBeCloseTo(1, 5))
  it('sees when 80% does not come true', () => {
    const { brain } = newMind(demoBank)
    brain.bins[3] = { n: 100, p: 70, ok: 71 }
    brain.bins[4] = { n: 100, p: 88, ok: 60 }
    brain.bins[0] = { n: 3, p: 0.3, ok: 0 }
    expect(saidAndCame(brain).map((r) => [Math.round(r.said * 100), r.fits])).toEqual([[70, true], [88, false]])
  })
})

/* Required, so a new field in Signal is a type error here until the dashboard can show it. */
const full: Required<Omit<Signal, 'under'>> = {
  visit: '12345678-0000-4000-8000-000000000000', edit: 1, shown: 90, card: ['a-open'], seq: 7, epoch: 1, at: '2026-12-22T18:00:00.000Z', about: 'stop-line', q: 'stop-line.1', kind: 'mc', topic: 'rules', where: 'drive', ok: false, given: 'Go', chars: 90, hard: true, taught: true, guessed: true,
  ms: 4200, first: 1500, switches: 2, looks: 3, away: 8000, idle: 2000, scrolls: 1, input: 'touch', dwell: 6000, replays: 1, handbook: 1, screen: 'phone', hour: 10.5, weekday: 2, pos: 4, gap: 7200,
  p: 0.7, pMemory: 0.6, pSkill: 0.7, pRegression: 0.8, pNetwork: 0.75, before: 0.5, known: 0.3, after: 0.8, pace: -1.5, gain: 0.012, move: 'repair', trial: true, reward: 0.4, values: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, -0.001], trace: [[1500, 'look 1'], [3000, 'change'], [4200, 'press 1']],
}
describe('the signals', () => {
  it('shows every field that is stored', () => {
    expect([...FIELD_NAMES].sort()).toEqual(Object.keys(full).sort())
    expect(total(everything(full).map((g) => g.rows.length))).toBe(Object.keys(full).length)
  })
  it('leaves out what was not measured', () => {
    const rows = everything({ ...full, ms: undefined, dwell: undefined }).flatMap((g) => g.rows.map(([k]) => k))
    expect(rows).not.toContain('Time to answer')
  })
  it('says what stood out', () => expect(noticed(full)).toEqual(['4.2 seconds', 'much faster than usual', 'changed your mind 2 times', 'left the app for 8.0 seconds', 'you said it was a guess', 'explanation open for 6.0 seconds', 'watched it again', 'opened the handbook']))
})

describe('the words', () => {
  it('cover every strategy, model and habit', () => {
    for (const m of MOVES) expect(MOVE_TEXT[m].does).toBeTruthy()
    for (const e of EXPERTS) expect(EXPERT_TEXT[e].does).toBeTruthy()
    const h = freshHabits()
    for (const g of GROUPS) for (const list of [HABIT_TEXT[g].label, HABIT_TEXT[g].when, HABIT_TEXT[g].better, HABIT_TEXT[g].worse]) expect(list).toHaveLength(h[g].length)
    expect(JSON.stringify([MOVE_TEXT, EXPERT_TEXT, HABIT_TEXT, KIND_TEXT, LASTS_TEXT])).not.toMatch(/[\u2013\u2014]/)
  })
  it('describe the same questions as the real bank', () => expect(demoBank.facts.map((f) => f.id)).toEqual(BANK.facts.map((f) => f.id)))
})

describe('the page', () => {
  const page = (i: Partial<Instructor>, testDate: string | undefined = localDate(new Date(test)), more: Partial<DashboardProps> = {}) => renderToStaticMarkup(createElement(Dashboard, {
    instructor: { tick: 0, recent: [], test, paused: false, ...i }, bank: demoBank, state: { ...freshState(), testDate }, today: localDate(new Date(now)), onDrive: () => {}, onPause: () => {}, onErase: async () => {}, onHome: () => {}, ...more,
  }))
  const clean = (html: string) => { expect(html).not.toMatch(/NaN|undefined|Infinity|\[object|[\u2013\u2014]/); return html }
  it('waits, and says when something went wrong', () => {
    expect(clean(page({}))).toContain('starting the engine')
    expect(clean(page({ error: 'The network is down.' }))).toMatch(/could not start\. The network is down\..*Try again/)
  })
  it('offers to try again when the questions did not load', () => {
    const html = clean(page({ mind: many.mind }, undefined, { bank: undefined, bankError: 'The questions are not ready yet.', onRetry: () => {} }))
    expect(html).toMatch(/The questions did not load\. The questions are not ready yet\..*Try again/)
    expect(html).not.toContain('starting the engine')
  })
  it('gives no forecast before the first answer', () => {
    const html = clean(page({ mind: newMind(demoBank) }))
    expect(html).toContain('No forecast yet')
    expect(html).toContain('Never measured')
    expect(html).not.toContain('Chance to pass')
    expect(html).not.toContain('Erase it')
  })
  it('calls a forecast from few answers an early guess', () => {
    expect(clean(page({ mind: some.mind, recent: some.recent }))).toContain('This is an early guess from 12 answers')
    expect(clean(page({ mind: many.mind, recent: many.recent }))).not.toContain('early guess')
  })
  it('answers the ten questions in order', () => {
    const html = clean(page({ mind: many.mind, recent: many.recent }))
    const at = ['Chance to pass on test day', 'What helps most now', 'Where the points are', 'About to fade', 'The 20 practice tests', 'How you learn', 'Which strategies work for you', 'How well it knows you', 'The networks at work', 'What it notices, answer by answer', 'Your data'].map((x) => html.indexOf(x))
    expect(at.every((x, i) => x > 0 && (!i || x > at[i - 1]))).toBe(true)
    expect(html).toContain('href="/api/signals"')
  })
  it('says so without a test date and while paused', () => {
    expect(page({ mind: many.mind }, '')).toContain('There is no test date yet')
    const past = page({ mind: many.mind }, localDate(new Date(now - 2 * DAY)))
    expect(past).toContain('Your test date has passed, so this looks a week ahead. You can set a new one in Settings on the home page.')
    expect(past).not.toContain('There is no test date yet')
    expect(page({ mind: many.mind, paused: true })).toContain('Measuring is paused')
  })
  it('says how many of the 20 tests to expect a pass on', () => {
    const passes = passesToExpect(many.mind.brain.exam(now, EXAM_PASS).tests)
    const html = clean(page({ mind: many.mind, recent: many.recent }))
    expect(html).toContain(passes ? `A real try can land a few points higher or lower, so right now you would pass about ${passes} of the 20.` : 'Right now none of them is likely to be a pass.')
    expect(html).not.toContain('expect to pass all')
  })
  it('compares with what was expected, and never shows how long things last as a number', () => {
    const { mind } = simulate(60, now, test)
    mind.brain.pace = { mean: Math.log(1.26), v: 0.0015 }
    for (const [mean, title] of [[0.3, 'Longer than expected'], [-0.3, 'Shorter than expected'], [0.01, 'About average']] as const) {
      mind.brain.keep = { mean, v: 0.002 }
      const html = clean(page({ mind }))
      expect(html).toMatch(/26% more<small>than expected for questions this long\. Likely 1\.2 to 1\.4 times\./)
      expect(html).toContain(title)
      expect(html).not.toMatch(/average learner|% longer|% shorter|times as long/)
    }
  })
  it('does not claim more misses than there were', () => {
    const m = newMind(demoBank)
    expect(nextSteps(m, test, 20).some((s) => s.kind === 'fix')).toBe(false)
    const html = clean(page({ mind: many.mind, recent: many.recent })), fix = nextSteps(many.mind, test, many.mind.brain.exam(test, EXAM_PASS).score).find((s) => s.kind === 'fix')
    /* A few misses that hardly ever come up are not worth a line. About one made-up learner in 25 has only those. */
    if (!fix || fix.open < 0.1) expect(html).not.toContain('you may have missed')
    else expect(html).toContain(fix.count === 1 ? 'Fix one thing you may have missed' : `Fix ${fix.count} things you may have missed`)
  })
  it('follows a new answer', () => {
    const before = page({ mind: some.mind, recent: some.recent })
    some.answer(now)
    const after = clean(page({ mind: some.mind, recent: some.recent, tick: 1 }))
    expect(after).toContain('13 answers')
    expect(after).not.toBe(before)
  })
})

describe('the result from before release', () => {
  it('was measured with the networks that ship', () => {
    expect(REPORT.weights).toBe(WEIGHTS.version)
    const r = tryout()!
    expect(r.learners).toBeGreaterThanOrEqual(500)
    for (const x of [r.before, r.mine, r.tests]) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(EXAM_LEN) }
  })
})

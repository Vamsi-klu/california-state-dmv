import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BANK } from '../bank/index.ts'
import { indexBank } from '../src/lib/bank'
import { RULES } from '../src/data'
import { advance, answer, freshState, markReviewed, markStudied, planFor, reviewCard, rulesForDay, startDay, startTest, studyCard } from '../src/lib/engine'
import type { State } from '../src/lib/engine'
import { Activity, ClearLog, describe as entry } from '../src/screens/Activity'
import { Exam } from '../src/screens/Exam'
import { Home } from '../src/screens/Home'
import { Login } from '../src/screens/Login'
import { Notebook } from '../src/screens/Notebook'
import { TeachCard } from '../src/ui/TeachCard'

const bank = indexBank(BANK)
const today = '2026-12-22'
const nothing = () => {}
const home = (s: Partial<State>, loaded = true) => renderToStaticMarkup(createElement(Home, {
  state: { ...freshState(), ...s }, user: { id: 'x', username: 'x' }, status: 'saved', today, patch: nothing, drive: nothing, go: nothing, ins: { tick: 0, recent: [], test: 0, paused: false }, bank: loaded ? bank : undefined,
  reset: nothing, onLogout: async () => {}, onDeleted: nothing, onDropExam: nothing,
} as unknown as Parameters<typeof Home>[0]))
const done = (right: number) => ({ on: today, right, total: 36 })
/** The answer to one row of the list beside the gauge. */
const row = (html: string, name: string) => html.match(new RegExp(`<dt>${name}</dt><dd>(.*?)</dd>`))?.[1]

describe('the activity log', () => {
  const answer = (data: Record<string, string | number | boolean>) => entry({ id: '1', at: '2026-12-22T18:00:00Z', type: 'answer', data }, bank)
  it('shows the words of a question from the 20 tests', () => {
    const { q } = bank.question.get('hill.1')!
    expect(answer({ q: 'hill.1', rule: 'hill', ok: true, given: 'A steep downhill', ms: 4200, where: 'topics', signal: true })).toEqual({ title: `Right: ${q.q}`, detail: 'You picked "A steep downhill", 4.2 seconds, topic practice', mood: 'ok' })
  })
  it('names only the rule when an update put another question in the place of the one that was asked', () => {
    expect(answer({ q: 'l-right-h2', rule: 'l-right', ok: false, given: 'Swing left first, then turn right', where: 'test', signal: true }).title).toMatch(/^Wrong: You want to turn right into a narrow street/)
    expect(answer({ q: 'l-right-h2', rule: 'l-right', ok: false, given: 'Turn only after a complete stop', where: 'test', signal: true }).title).toBe('Wrong: Right turns')
  })
  it('leaves the time out when it was not measured', () => expect(answer({ q: 'hill.1', rule: 'hill', ok: false, given: 'A cliff', where: 'drive', signal: true }).detail).toBe('You picked "A cliff", drive with your instructor'))
})

describe('the card of a missed rule', () => {
  const card = (given?: string) => renderToStaticMarkup(createElement(TeachCard, { id: 'l-right', button: 'Got it, test me', onNext: nothing, missed: { q: 'l-right-h2', given } }))
  it('starts with what was picked', () => { for (const x of ['You want to turn right into a narrow street', '<span>You picked</span> Swing left first, then turn right', '<span>Right answer</span> Stay close to the right edge']) expect(card('Swing left first, then turn right')).toContain(x) })
  it('shows only the rule when the answer belongs to a question that is gone', () => {
    const html = card('Turn only after a complete stop')
    expect(html).not.toMatch(/You picked|Right answer|narrow street/); expect(html).toContain('Do not swing wide')
  })
})

describe('the home page', () => {
  it('asks for answers until a solid forecast', () => expect(home({})).toContain('<strong>0 of 20</strong><span>answers until a solid forecast</span>'))
  it('does not say that nothing is known while the instructor still reads the answers', () => {
    const html = home({ concepts: { 's-stop': { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false } as State['concepts'][string] } })
    expect(html).toContain('getting your forecast ready'); expect(html).toContain('Take the wheel'); expect(html).not.toContain('of 20</strong>')
  })
  it('counts one of the 20 tests as a test', () => {
    const html = home({ runs: { 3: done(30) }, concepts: { 's-stop': { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false } as State['concepts'][string] }, bank: { hill: { n: 1, r: 1, ok: true, on: today, q: 'hill.1' } } })
    expect(row(html, 'Best test score')).toBe('83%')
    expect(row(html, 'Facts from the 20 tests')).toBe(`1 of ${bank.facts.length} known`)
    expect(html).toContain('These are the rules of the plan. You passed a test.')
    expect(html).not.toContain('until you pass a practice test')
    expect(row(html, 'Pass mark')).toBeUndefined()
  })
  it('shows a score below the pass mark too, and no facts before they are loaded', () => {
    const html = home({ runs: { 3: done(20) } }, false)
    expect([row(html, 'Best test score'), row(html, 'Pass mark'), row(html, 'Facts from the 20 tests')]).toEqual(['56%', '80%', undefined])
    expect(row(home({}), 'Best test score')).toBe('None yet')
  })
  it('offers a new date once the test day is over', () => {
    expect(row(home({ testDate: '2026-12-20' }), 'Test day')).toMatch(/^How did it go\? <button.*>Set a new date<\/button>$/)
    expect(row(home({ testDate: '2026-12-25' }), 'Test day')).toBe('3 days away')
  })
  /** Someone who finished the three study days before they got their last four rules. */
  const before = (): State => {
    let s = { ...freshState(), driveAhead: true }
    for (const day of [1, 2, 3] as const) {
      const rules = rulesForDay(day).slice(0, -4)
      s = { ...s, concepts: { ...s.concepts, ...Object.fromEntries(rules.map((id) => [id, { seen: 1, right: 1, wrong: 0, streak: 1, lastRight: true, needsLesson: false, studied: true } as unknown as State['concepts'][string]])) }, days: { ...s.days, [day]: { on: '2026-12-20', right: rules.length, total: rules.length, missed: [] } } }
    }
    return s
  }
  const sign = (html: string) => [html.match(/<span class="exit-tab">(.*?)<\/span>/)?.[1], html.match(/<h1>(.*?)<\/h1>/)?.[1], html.match(/<h1>.*?<\/h1><p>(.*?)<\/p>/)?.[1]]
  it('shows the day that is open until its last question is answered', () => {
    let s = startDay(before(), 1, today)
    expect(sign(home(s))).toEqual(['Day 1 of 8', planFor(1).title, '4 rules left today'])
    while (studyCard(s.session!)) s = markStudied(s, today)
    s = advance(answer(s, true, today))
    const html = home(s)
    expect(sign(html)).toEqual(['Day 1 of 8', planFor(1).title, '3 rules left today'])
    expect(html).toContain('Keep driving'); expect(html).toMatch(/<li class="here">.*?<h3>[^<]*<\/h3><p>Today<\/p>/)
    /* The last answer is given, but not the tap after it. */
    for (let i = 0; i < 3; i++) s = i < 2 ? advance(answer(s, true, today)) : answer(s, true, today)
    expect(sign(home(s))[2]).toBe('All answered, one tap to finish')
  })
  it('goes on with a day that is open, also when a new one would have to wait until tomorrow', () => {
    /* Day 2 was started ahead of time, and "Drive ahead" was turned off again. */
    const one = { ...freshState(), concepts: Object.fromEntries(rulesForDay(1).map((id) => [id, { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false, studied: true }])), days: { 1: { ...done(48), total: 48, missed: [] } } }
    expect(sign(home(one))[1]).toBe('Day 1 is done')
    const html = home(startDay(one, 2, today))
    expect(sign(html)).toEqual(['Day 2 of 8', planFor(2).title, '48 rules left today']); expect(html).toContain('Keep driving')
  })
  it('counts a revision card until its question is answered', () => {
    const all = { ...before(), concepts: Object.fromEntries(RULES.map((r) => [r.id, { seen: 1, right: 1, wrong: 0, streak: 1, lastRight: true, needsLesson: false, studied: true } as unknown as State['concepts'][string]])) }
    let s: State = startDay(all, 8, today)
    const cards = RULES.length / 4
    expect(sign(home(s))[2]).toBe(`${cards} cards left today`)
    while (reviewCard(s.session!) !== cards - 1) s = reviewCard(s.session!) === undefined ? advance(answer(s, true, today)) : markReviewed(s, [], today)
    s = markReviewed(s, [], today)
    expect(sign(home(s))[2]).toBe('1 card left today')
    expect(sign(home(answer(s, true, today)))[2]).toBe('All answered, one tap to finish')
  })
  it('says the same time for the same number of rules', () => {
    const legs = (left: number) => [...home({ ...before(), session: { ...startDay(freshState(), 1, today).session!, items: rulesForDay(1).slice(0, left).map((id) => `${id}-1`), rules: rulesForDay(1).slice(0, left) } }).matchAll(/<small>(about \d+ min)<\/small>/g)].map((m) => m[1])
    expect(legs(4)).toEqual(['about 3 min', 'about 6 min', 'about 3 min']); expect(legs(8)[2]).toBe('about 6 min'); expect(legs(16)[2]).toBe('about 10 min'); expect(legs(48)[2]).toBe('about 30 min')
    /* Four rules on each of 36 cards are more to read than 48 new ones. */
    const studied = { ...done(48), total: 48, missed: [] }, learned = Object.fromEntries(RULES.map((r) => [r.id, { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false, studied: true }]))
    const html = home({ concepts: learned, days: { 1: studied, 2: studied, 3: studied }, driveAhead: true })
    expect([...html.matchAll(/<small>(about \d+ min)<\/small>/g)].map((m) => m[1])).toEqual(['about 6 min', 'about 12 min', 'about 45 min'])
  })
  it('does not count days that only got new rules as days the plan still takes', () => {
    /* Five days to go: the revision, three tests and the final. The new rules fit in today. */
    const html = home({ ...before(), driveAhead: false, testDate: '2026-12-26' })
    expect(row(html, 'Tight schedule')).toMatch(/^5 days of the plan left/); expect(html).toContain('This adds 5 alerts to your calendar')
    expect(row(home({ ...before(), driveAhead: false, testDate: '2026-12-27' }), 'Tight schedule')).toBeUndefined()
  })
  it('makes the horizontal route list keyboard-focusable', () => {
    const html = home({})
    expect(html).toContain('class="route" tabindex="0" aria-label="Eight-day route"')
    expect(html).not.toMatch(/[\u2013\u2014]/)
  })
  it('does not evaluate ins.forecast until at least 20 answers exist', () => {
    let reads = 0
    const makeIns = (n: number) => ({
      mind: { brain: { n } },
      tick: 0,
      recent: [],
      test: 0,
      paused: false,
      get forecast() { reads++; return { pass: 0.82, low: 0.74, high: 0.89, score: 31, scoreLow: 29, scoreHigh: 33, tests: [] } },
    })
    for (const n of [0, 19]) {
      const html = renderToStaticMarkup(createElement(Home, {
        state: freshState(), today, patch: nothing, drive: nothing, go: nothing, ins: makeIns(n), bank, onSettings: nothing, onDropExam: nothing,
      } as unknown as Parameters<typeof Home>[0]))
      expect(html).toContain(`<strong>${n} of 20</strong>`)
      expect(reads).toBe(0)
    }
    const readyHtml = renderToStaticMarkup(createElement(Home, {
      state: freshState(), today, patch: nothing, drive: nothing, go: nothing, ins: makeIns(20), bank, onSettings: nothing, onDropExam: nothing,
    } as unknown as Parameters<typeof Home>[0]))
    expect(reads).toBe(1)
    expect(readyHtml).toContain('<strong>82%</strong>')
  })
})

describe('the login screen', () => {
  it('renders cleanly and transitions immediately without an artificial gate delay', () => {
    const html = renderToStaticMarkup(createElement(Login, { onIn: nothing }))
    expect(html).toContain('Permit Road Trip')
    expect(html).toContain('Log in')
    const src = readFileSync('src/screens/Login.tsx', 'utf8')
    expect(src).not.toContain('1150')
    expect(src).toContain('primeBank(r.bankVersion)')
    expect(src).toContain('warmBrainware()')
    expect(src).toContain('else onIn(r.user)')
  })
})

describe('activity log deletion UI', () => {
  it('renders confirmation, busy state, and alert errors cleanly', () => {
    const ask = renderToStaticMarkup(createElement(ClearLog, { step: 'ask', error: '', onConfirm: nothing, onCancel: nothing }))
    expect(ask).toContain('This deletes your activity log for good. Your scores, topics and account stay. You cannot undo it.')
    expect(ask).toContain('Yes, delete log')
    expect(ask).toContain('Keep it')
    expect(ask).not.toMatch(/[\u2013\u2014]/)

    const busy = renderToStaticMarkup(createElement(ClearLog, { step: 'busy', error: '', onConfirm: nothing, onCancel: nothing }))
    expect(busy).toContain('Deleting')
    expect(busy).toMatch(/disabled=""/)

    const failed = renderToStaticMarkup(createElement(ClearLog, { step: 'ask', error: 'Offline.', onConfirm: nothing, onCancel: nothing }))
    expect(failed).toContain('role="alert"')
    expect(failed).toContain('Offline.')
  })
  it('accepts optional onClearLog on Activity', () => {
    const html = renderToStaticMarkup(createElement(Activity, { before: async () => {}, bank, onClearLog: async () => {}, onHome: nothing }))
    expect(html).toContain('Your activity')
  })
})

describe('the mistakes notebook', () => {
  const notebook = (s: Partial<State>, extra: Partial<Parameters<typeof Notebook>[0]> = {}) =>
    renderToStaticMarkup(createElement(Notebook, { state: { ...freshState(), ...s }, today, onFix: nothing, onPractice: nothing, onHome: nothing, ...extra }))

  it('shows an error and Try again button when the 20-test bank failed to load', () => {
    const html = notebook({}, { bank: undefined, bankError: 'Could not load questions.', onRetry: nothing })
    expect(html).toContain('To fix from the 20 tests')
    expect(html).toContain('Could not load questions.')
    expect(html).toContain('Try again')
    expect(html).not.toContain('Nothing waiting. Missed rules show up here.')
  })
  it('shows a loading state instead of Nothing waiting when 20-test misses exist and bank is still loading', () => {
    const html = notebook({ bank: { hill: { n: 1, r: 0, ok: false, on: today, q: 'hill.1' } } }, { bank: undefined })
    expect(html).toContain('Loading your missed questions')
    expect(html).not.toContain('Nothing waiting. Missed rules show up here.')
  })
  it('shows Nothing waiting when there are no missed rules or 20-test misses', () => {
    expect(notebook({}, { bank: undefined })).toContain('Nothing waiting. Missed rules show up here.')
  })
})

describe('the practice exam page', () => {
  it('offers Keep driving when a session of the plan is open and onContinue is provided', () => {
    const s = startDay(freshState(), 1, today)
    const html = renderToStaticMarkup(createElement(Exam, { state: s, onStart: nothing, onResume: nothing, onHome: nothing, onContinue: nothing }))
    expect(html).toContain('Finish the day you started first.')
    expect(html).toContain('Keep driving')
  })
  it('offers Drop it when a practice exam is open and onDrop is provided', () => {
    const s = startTest(freshState(), today)
    const html = renderToStaticMarkup(createElement(Exam, { state: s, onStart: nothing, onResume: nothing, onHome: nothing, onDrop: nothing }))
    expect(html).toContain('Continue at question 1')
    expect(html).toContain('Drop it')
  })
})

describe('app wiring and bundle boundaries', () => {
  it('wires cross-screen props in App.tsx and keeps heavy SVG visuals out of bits.tsx', () => {
    const app = readFileSync('src/App.tsx', 'utf8')
    expect(app).toContain('onClearLog={clearLog}')
    expect(app).toContain('bankError={bankError} onRetry={retryBank}')
    expect(app).toContain('onContinue={drive} onDrop={closeExam}')
    expect(app).toContain('onMore={(givenUpIds = [])')

    const bits = readFileSync('src/ui/bits.tsx', 'utf8')
    expect(bits).not.toContain('./Road')
    expect(bits).not.toContain('./RoadSign')
    expect(bits).not.toContain('./SceneView')
    expect(bits).not.toContain('./Sign')
    expect(bits).not.toContain('VisualView')
  })
})

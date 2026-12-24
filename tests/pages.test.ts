import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BANK } from '../bank/index.ts'
import { indexBank } from '../src/lib/bank'
import { freshState, startDay, startTest } from '../src/lib/engine'
import type { State } from '../src/lib/engine'
import { Activity, ClearLog, describe as entry } from '../src/screens/Activity'
import { Exam } from '../src/screens/Exam'
import { Home } from '../src/screens/Home'
import { Login } from '../src/screens/Login'
import { Notebook } from '../src/screens/Notebook'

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
  it('leaves the time out when it was not measured', () => expect(answer({ q: 'hill.1', rule: 'hill', ok: false, given: 'A cliff', where: 'drive', signal: true }).detail).toBe('You picked "A cliff", drive with your instructor'))
})

describe('the home page', () => {
  it('asks for answers until a solid forecast', () => expect(home({})).toContain('<strong>0 of 20</strong><span>answers until a solid forecast</span>'))
  it('counts one of the 20 tests as a test', () => {
    const html = home({ runs: { 3: done(30) }, concepts: { 's-stop': { seen: 1, right: 1, wrong: 0, lastRight: true, needsLesson: false } as State['concepts'][string] }, bank: { hill: { n: 1, r: 1, ok: true, on: today, q: 'hill.1' } } })
    expect(row(html, 'Best test score')).toBe('83%')
    expect(row(html, 'Facts from the 20 tests')).toBe(`1 of ${bank.facts.length} known`)
    expect(html).toContain('These are the rules of the seven-day plan. You passed a test.')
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
  it('makes the horizontal route list keyboard-focusable', () => {
    const html = home({})
    expect(html).toContain('class="route" tabindex="0" aria-label="Seven-day route"')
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
  it('offers Keep driving when a 7-day session is open and onContinue is provided', () => {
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

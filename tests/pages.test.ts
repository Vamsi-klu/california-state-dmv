import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BANK } from '../bank/index.ts'
import { indexBank } from '../src/lib/bank'
import { freshState } from '../src/lib/engine'
import type { State } from '../src/lib/engine'
import { describe as entry } from '../src/screens/Activity'
import { Home } from '../src/screens/Home'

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
})

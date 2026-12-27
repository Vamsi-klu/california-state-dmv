import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { REPORT } from '../src/brain/report'
import type { Comparison, Honesty } from '../src/brain/report'

const main: Pick<Comparison, 'policies' | 'forecast'> = REPORT, second = REPORT.other

describe('what was measured before release', () => {
  const all = (g: Pick<Comparison, 'forecast'>): Honesty[] => [...g.forecast.answers, ...g.forecast.days]
  it('holds the truth in the likely range at least 3 times out of 4, for both groups', () => {
    expect(main.forecast.answers.map((h) => h.after)).toEqual([40, 100, 200, 400]); expect(main.forecast.days.map((h) => h.after)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    for (const h of [...all(main), ...all(second)]) { expect(h.learners).toBeGreaterThan(50); expect(h.inside, `after ${h.after}`).toBeGreaterThanOrEqual(0.75) }
  })
  it('says about what is true after every day of the plan', () => {
    for (const h of main.forecast.days) expect(Math.abs(h.said - h.true), `day ${h.after}`).toBeLessThan(0.08)
    /* Too hopeful for people who forget faster. The README says so. */
    for (const h of second.forecast.days) expect(Math.abs(h.said - h.true), `day ${h.after}`).toBeLessThan(0.15)
    for (const h of main.forecast.answers) expect(Math.abs(h.said - h.true), `${h.after} answers`).toBeLessThan(0.08)
  })
  it('is what the README says', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8'), pct = (x: number) => `${Math.round(100 * x)}%`
    const row = (start: string) => readme.split('\n').find((l) => l.startsWith(`| ${start} |`))?.split('|').slice(2, -1).map((x) => x.trim())
    main.forecast.answers.forEach((h, i) => { const o = second.forecast.answers[i]; expect(row(`After ${h.after} answers`)).toEqual([h.said, h.true, h.inside, o.said, o.true, o.inside].map(pct)) })
    main.forecast.days.forEach((h, i) => { const o = second.forecast.days[i]; expect(row(`The plan, after day ${h.after}`)).toEqual([h.said, h.true, h.inside, o.said, o.true, o.inside].map(pct)) })
    for (const [name, says] of [['the coach, learning live', 'Your instructor, as it runs in the app'], ['biggest gain', 'Always the question that adds the most right now'], ['most asked first', 'Most asked questions first'], ['flashcards', 'Flashcards'], ['tests in order', 'The 20 tests in order'], ['weakest topic first', 'Weakest topic first'], ['random', 'Random questions']]) {
      const [p, o] = [main, second].map((g) => g.policies.find((x) => x.name === name)!)
      expect(row(says)).toEqual([p.score.toFixed(1), pct(p.pass), o.score.toFixed(1), pct(o.pass)])
    }
  })
})

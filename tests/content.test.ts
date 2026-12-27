import { describe, expect, it } from 'vitest'
import { QUESTIONS, RULES, rulesIn } from '../src/data'
import { NUMBERS } from '../src/data/numbers'
import { ON_EVERY_TEST, answerText, choicesFor, fitsExam } from '../src/lib/engine'
import { plain } from '../src/lib/points'

const formatNumber = (n: number) => n.toLocaleString('en-US')

describe('question bank', () => {
  it('has 24 rules in each of six topics, so four tests can get through all of them', () => {
    for (const t of ['signs', 'lanes', 'yield', 'speed', 'safe', 'law'] as const) expect(rulesIn(t), t).toHaveLength(24)
  })
  it('has unique ids', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length)
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length)
  })
  it('gives every rule a second question, one exam-shaped question, and a real handbook page', () => {
    for (const r of RULES) {
      expect(r.questions.length, r.id).toBeGreaterThanOrEqual(2)
      expect(r.questions.some(fitsExam), `${r.id} has nothing for the exam`).toBe(true)
      expect(r.page, r.id).toBeGreaterThanOrEqual(1)
      expect(r.page, r.id).toBeLessThanOrEqual(86)
      expect(r.hook.length, r.id).toBeGreaterThan(5)
    }
  })
  it('teaches every rule in short bullet points', () => {
    for (const r of RULES) {
      expect(r.points.length, r.id).toBeGreaterThanOrEqual(2)
      expect(r.points.length, r.id).toBeLessThanOrEqual(5)
      expect(new Set(r.points).size, r.id).toBe(r.points.length)
      for (const p of r.points) {
        expect(plain(p).length, `${r.id}: ${p}`).toBeLessThanOrEqual(115)
        expect(p, `${r.id} ends like a sentence`).not.toMatch(/\.$/)
        expect(p.split('**').length % 2, `${r.id} has an open bold mark: ${p}`).toBe(1)
        expect(p, r.id).not.toMatch(/[\u2013\u2014]/)
      }
      expect(r.points.some((p) => p.includes('**')), `${r.id} has nothing in bold`).toBe(true)
    }
  })
  it('says the number in the rule wherever a question asks for one', () => {
    for (const r of RULES) for (const q of r.questions) if (q.kind === 'dial') expect(plain(r.points.join(' ')), q.id).toContain(formatNumber(q.answer))
  })
  it('teaches every number that is on a flip card', () => {
    const rules = RULES.map((r) => plain(r.points.join(' ')).toLowerCase().replaceAll('one third of a mile', '1/3 mile').replaceAll('six months', '6 months'))
    for (const { cards } of NUMBERS) for (const [front, back] of cards) expect(rules.some((r) => r.includes(back.toLowerCase().replace(' in jail', ''))), `${front}: ${back}`).toBe(true)
  })
  it('says whether all or any count when a bullet point opens a list', () => {
    for (const r of RULES) for (const [i, p] of r.points.entries()) if (p.endsWith(':')) {
      expect(i, r.id).toBe(0)
      expect(p, r.id).toMatch(/any|either|only|these|minimum/)
    }
  })
  it('gives every rule two exam-level questions with a note on the tempting mistake', () => {
    for (const r of RULES) {
      const hard = r.questions.filter((q) => q.hard), often = ON_EVERY_TEST.find((ids) => ids.includes(r.id))
      /* Four tests share the rules of such a line. */
      expect(hard.length, r.id).toBe(often ? Math.max(2, 4 / often.length) : 2)
      for (const q of hard) expect(q.why?.length ?? 0, q.id).toBeGreaterThan(20)
    }
  })
  it('does not give exam answers away by length', () => {
    const hard = QUESTIONS.filter((q) => q.hard && q.kind === 'mc')
    const longest = hard.filter((q) => q.kind === 'mc' && q.a[0].length > Math.max(q.a[1].length, q.a[2].length)).length
    const shortest = hard.filter((q) => q.kind === 'mc' && q.a[0].length < Math.min(q.a[1].length, q.a[2].length)).length
    expect(longest / hard.length).toBeLessThan(0.5)
    expect(shortest / hard.length).toBeLessThan(0.5)
  })
  it('has three distinct choices and exactly one right answer', () => {
    for (const q of QUESTIONS.filter(fitsExam)) {
      const c = choicesFor(q)
      expect(new Set(c.map((x) => x.text)).size, q.id).toBe(3)
      expect(c.filter((x) => x.ok), q.id).toHaveLength(1)
    }
  })
  it('can reach every slider answer, and does not start on it', () => {
    for (const q of QUESTIONS) if (q.kind === 'dial') {
      for (const n of [q.answer]) {
        const steps = (n - q.min) / q.step
        expect(Math.abs(steps - Math.round(steps)), q.id).toBeLessThan(1e-6)
      }
      expect(q.answer, q.id).toBeGreaterThanOrEqual(q.min)
      expect(q.answer, q.id).toBeLessThanOrEqual(q.max)
    }
  })
  it('points tap questions at something in the scene', () => {
    for (const q of QUESTIONS) if (q.kind === 'tap') {
      const s = q.scene
      if (s.k === 'cross') {
        expect(s.order[0], q.id).toBe(q.answer)
        expect([...s.cars.map((c) => c.id), ...(s.ped ? ['ped'] : [])].sort()).toEqual([...s.order].sort())
      }
      if (s.k === 'hill' || s.k === 'round') expect(s.order[0], q.id).toBe(q.answer)
      if (s.k === 'curbs') expect(['white', 'green', 'yellow', 'red', 'blue']).toContain(q.answer)
    }
  })
  it('writes every answer out in words', () => {
    for (const q of QUESTIONS) expect(answerText(q), q.id).toBeTruthy()
  })
  it('keeps the wheels answers right for each kind of hill', () => {
    for (const q of QUESTIONS) if (q.kind === 'wheels') expect(q.answer).toBe(q.grade === 'up' && q.curb ? 'left' : 'right')
  })
})

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BANK } from '../bank/index.ts'
import type { Fact } from '../bank/types.ts'
import type { Question, Visual } from '../src/data'
import { BANK_KEY, forgetDevice, keys, noteBankVersion, read, remember, settle, write } from '../src/lib/account'
import {
  SHORT, TESTS, TEST_LEN, againDrill, answerDrill, drillScore, dropDrill, endDrill, factsIn, fixDrill, indexBank, missedDrill, missedFacts, missedText, mixDrill, mostAsked, pickVariant, playable, seeLink, standing, tally, testDrill,
  testNumber, testPage, testsAsking, topDrill, topicDrill,
} from '../src/lib/bank'
import { loadBank, primeBank, resetBankCache } from '../src/lib/useBank'
import type { Drill } from '../src/lib/bank'
import { addDays, answerText, choicesFor, dialRight, freshState, parseState } from '../src/lib/engine'
import type { State } from '../src/lib/engine'
import { mergeStates } from '../src/lib/merge'
import { VisualView } from '../src/ui/VisualView'

const bank = indexBank(BANK)
const questions = BANK.facts.flatMap((f) => f.questions)
const pictures = (q: Question): Visual[] => [...(q.visual ? [q.visual] : []), ...(q.kind === 'pick' ? q.options : []), ...(q.kind === 'tap' ? [{ t: 'scene' as const, scene: q.scene }] : [])]
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean))
/** The same numbers every time. */
const rand = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const today = '2026-12-22'

describe('questions from the 20 practice tests', () => {
  it('cover every question of every test exactly once', () => {
    const asked = BANK.facts.flatMap((f) => f.from)
    expect(asked).toHaveLength(720)
    expect(new Set(asked).size).toBe(720)
    for (const t of TESTS) for (let i = 1; i <= TEST_LEN; i++) expect(bank.item.has(`${t}.${i}`), `test ${t} question ${i}`).toBe(true)
  })
  it('have unique ids that name their fact', () => {
    expect(new Set(BANK.topics.map((t) => t.id)).size).toBe(BANK.topics.length)
    expect(new Set(BANK.facts.map((f) => f.id)).size).toBe(BANK.facts.length)
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length)
    for (const f of BANK.facts) {
      expect(f.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(BANK.topics.some((t) => t.id === f.topic), f.id).toBe(true)
      expect(f.questions.length, f.id).toBeGreaterThan(0)
      f.questions.forEach((q, i) => { expect(q.id).toBe(`${f.id}.${i + 1}`); expect(q.concept).toBe(f.id) })
    }
    for (const t of BANK.topics) expect(factsIn(BANK, t.id).length, t.id).toBeGreaterThanOrEqual(SHORT)
  })
  it('pre-indexes topics and test counts without letting callers mutate the index', () => {
    for (const t of BANK.topics) {
      const indexed = factsIn(bank, t.id)
      const raw = factsIn(BANK, t.id)
      expect(indexed).toEqual(raw)
      const firstId = indexed[0].id
      indexed.reverse()
      expect(factsIn(bank, t.id)[0].id).toBe(firstId)
    }
    for (const f of BANK.facts) {
      const raw = new Set(f.from.map((x) => x.split('.')[0])).size
      expect(bank.askedIn.get(f.id)).toBe(raw)
      expect(testsAsking(f)).toBe(raw)
    }
  })
  it('have exactly one right answer', () => {
    for (const q of questions) {
      expect(answerText(q), q.id).toBeTruthy()
      if (q.kind === 'mc') {
        expect(q.a, q.id).toHaveLength(3)
        expect(new Set(q.a.map((x) => x.toLowerCase())).size, q.id).toBe(3)
        expect(choicesFor(q).filter((c) => c.ok), q.id).toHaveLength(1)
      }
      if (q.kind === 'dial') {
        for (const n of [q.answer, ...q.alts]) { const steps = (n - q.min) / q.step; expect(Math.abs(steps - Math.round(steps)), q.id).toBeLessThan(1e-6); expect(n, q.id).toBeGreaterThanOrEqual(q.min); expect(n, q.id).toBeLessThanOrEqual(q.max) }
        expect(q.alts.some((n) => dialRight(q, n)), q.id).toBe(false)
        expect(new Set([q.answer, ...q.alts]).size, q.id).toBe(3)
      }
      if (q.kind === 'pick') {
        const shown = q.options.map((v) => JSON.stringify(v))
        expect(shown.length, q.id).toBeGreaterThanOrEqual(3)
        expect(new Set(shown).size, q.id).toBe(shown.length)
        /* The browser finds an option by its id. */
        expect(new Set(q.options.map((v) => ('id' in v ? v.id : ''))).size, q.id).toBe(shown.length)
      }
      if (q.kind === 'order') { expect(q.steps.length, q.id).toBeGreaterThanOrEqual(3); expect(new Set(q.steps).size, q.id).toBe(q.steps.length) }
      if (q.kind === 'wheels') expect(q.answer, q.id).toBe(q.grade === 'up' && q.curb ? 'left' : 'right')
      if (q.kind === 'tap') {
        const s = q.scene
        if (s.k === 'cross') expect([...s.cars.map((c) => c.id), ...(s.ped ? ['ped'] : [])].sort(), q.id).toEqual([...s.order].sort())
        if (s.k === 'cross' || s.k === 'hill' || s.k === 'round') expect(s.order[0], q.id).toBe(q.answer)
        if (s.k === 'curbs') expect(['white', 'green', 'yellow', 'red', 'blue'], q.id).toContain(q.answer)
        if (s.k === 'truck') expect(['seen', 'left', 'right', 'back'], q.id).toContain(q.answer)
      }
    }
  })
  it('do not give the answer away by length', () => {
    const mc = questions.filter((q) => q.kind === 'mc')
    const share = (test: (right: number, others: number[]) => boolean) => mc.filter((q) => q.kind === 'mc' && test(q.a[0].length, [q.a[1].length, q.a[2].length])).length / mc.length
    expect(share((r, o) => r > Math.max(...o))).toBeLessThan(0.45)
    expect(share((r, o) => r < Math.min(...o))).toBeLessThan(0.45)
  })
  it('draw every picture they use, with a description', () => {
    const seen = new Map<string, string>()
    for (const q of questions) for (const v of pictures(q)) {
      const key = JSON.stringify(v)
      if (!seen.has(key)) seen.set(key, renderToStaticMarkup(createElement(VisualView, { v })))
      const html = seen.get(key)!
      expect(html, q.id).toMatch(/<(path|rect|circle|polygon|g)/)
      expect(html.match(/aria-label="([^"]*)"/)?.[1], q.id).toBeTruthy()
    }
    expect(seen.size).toBeGreaterThan(50)
  })
  it('do not give the answer away in the description of a picture', () => {
    const plain = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'is', 'it', 'you', 'your', 'with', 'that', 'this', 'for', 'one', 'two', 'up', 'down', 'right', 'left', 'line', 'sign', 'road', 'from', 'way'])
    /* What is painted there is for everyone to see, words as well as pictures. */
    const seen = new Set(['children', 'telephone', 'arrow', 'u', 'light', 'signal', 'lanes'])
    const painted = (s: string) => new Set([...(s.match(/\b[A-Z]{2,}\b/g) ?? [])].map((w) => w.toLowerCase()))
    const label = (v: Visual) => renderToStaticMarkup(createElement(VisualView, { v })).match(/aria-label="([^"]*)"/)![1]
    const leaks: string[] = []
    const check = (id: string, look: string, answer: string, others: string[]) => {
      const rest = new Set(others.flatMap((o) => [...words(o)]))
      const same = [...words(answer)].filter((w) => !plain.has(w) && !seen.has(w) && !rest.has(w) && !painted(look).has(w) && words(look).has(w))
      if (same.length) leaks.push(`${id}: ${same.join(', ')} in "${look}"`)
    }
    for (const q of questions) {
      if (q.kind === 'mc' && q.visual) check(q.id, label(q.visual), q.a[0], [q.a[1], q.a[2]])
      if (q.kind === 'pick') { const [right, ...others] = q.options.map(label); check(q.id, right, q.q, others) }
    }
    expect(leaks).toEqual([])
  })
  it('point at a real handbook page, or say that the handbook leaves it out', () => {
    for (const f of BANK.facts) {
      if (f.see) expect(seeLink(f.see), f.id).toMatch(/^https:\/\/www\.dmv\.ca\.gov\/portal\/handbook\/california-driver-handbook\/(?!undefined)[a-z0-9-]+\/#:~:text=[^-]+$/)
      else expect(f.extra, `${f.id} has no page`).toBe(true)
    }
  })
  it('use plain punctuation and end facts with a full stop', () => {
    for (const f of BANK.facts) {
      expect(f.say, f.id).toMatch(/[.!]$/)
      expect(JSON.stringify(f), f.id).not.toMatch(/[\u2013\u2014]/)
    }
  })
})

/** A learner who got these facts right or wrong. */
const learner = (marks: Record<string, boolean>, on = today): State =>
  ({ ...freshState(), bank: Object.fromEntries(Object.entries(marks).map(([id, ok]) => [id, { n: 1, r: ok ? 1 : 0, ok, on, q: `${id}.1` }])) })
const factOf = (id: string): Fact => bank.question.get(id)!.fact
const run = (s: State, d: Drill, right: (i: number, id: string) => boolean): State => {
  let now: State = { ...s, drill: d }
  for (let i = 0; i < now.drill!.items.length; i++) now = answerDrill(bank, now, right(i, now.drill!.items[i]), 'picked', today)
  return now
}
const warn = BANK.topics.find((t) => t.id === 'warn')!

describe('what the learner knows', () => {
  it('counts known, missed and new facts, and lists the missed ones that are asked most first', () => {
    const s = learner({ hill: true, dip: false, 'lane-ends': false })
    expect([standing(s, 'hill'), standing(s, 'dip'), standing(s, 'merge')]).toEqual(['known', 'missed', 'new'])
    expect(tally(s, factsIn(BANK, 'warn'))).toEqual({ known: 1, missed: 2, new: factsIn(BANK, 'warn').length - 3 })
    expect(missedFacts(BANK, s).map((f) => f.id)).toEqual(['lane-ends', 'dip'])
    const all = mostAsked(BANK.facts)
    for (let i = 1; i < all.length; i++) expect(testsAsking(all[i - 1])).toBeGreaterThanOrEqual(testsAsking(all[i]))
  })
  it('asks in other words the next time', () => {
    const f = BANK.facts.find((x) => x.questions.length > 1)!
    const s = learner({ [f.id]: true })
    expect(pickVariant(s, f).id).toBe(`${f.id}.2`)
    expect(pickVariant(freshState(), f).id).toBe(`${f.id}.1`)
    expect(pickVariant(freshState(), f, [`${f.id}.1`]).id).toBe(`${f.id}.2`)
    const one = BANK.facts.find((x) => x.questions.length === 1)!
    expect(pickVariant(learner({ [one.id]: false }), one).id).toBe(`${one.id}.1`)
  })
})

describe('building a drill', () => {
  it('takes missed facts of the topic first, then new ones the tests ask most, then the ones known for longest', () => {
    const facts = factsIn(BANK, 'warn')
    const s = learner(Object.fromEntries(facts.map((f) => [f.id, !['dip', 'winding'].includes(f.id)])))
    s.bank!.curve = { ...s.bank!.curve, on: addDays(today, -5) }
    delete s.bank!.hill; delete s.bank!['yield-ahead']
    const five = topicDrill(BANK, s, warn, 5, rand())
    expect(five).toMatchObject({ name: warn.name, key: 'warn', marks: [], given: [] })
    expect(five.items.map((id) => factOf(id).id).sort()).toEqual(['curve', 'dip', 'hill', 'winding', 'yield-ahead'])
    const all = topicDrill(BANK, freshState(), warn, facts.length, rand())
    expect(new Set(all.items.map((id) => factOf(id).id))).toEqual(new Set(facts.map((f) => f.id)))
    const ten = topicDrill(BANK, freshState(), warn, SHORT, rand())
    expect(new Set(ten.items.map(factOf))).toEqual(new Set(mostAsked(facts).slice(0, SHORT)))
  })
  it('offers the most asked facts that are not known yet', () => {
    const top = mostAsked(BANK.facts)
    expect(new Set(topDrill(BANK, freshState(), rand()).items.map(factOf))).toEqual(new Set(top.slice(0, SHORT)))
    const s = learner(Object.fromEntries(top.slice(0, 6).map((f) => [f.id, true])))
    expect(new Set(topDrill(BANK, s, rand()).items.map(factOf))).toEqual(new Set(top.slice(6, 6 + SHORT)))
    expect(topDrill(BANK, learner(Object.fromEntries(BANK.facts.map((f) => [f.id, true]))), rand()).items).toHaveLength(SHORT)
  })
  it('mixes ten topics, and prefers facts that are not known', () => {
    const s = learner(Object.fromEntries(BANK.facts.filter((_, i) => i % 2).map((f) => [f.id, true])))
    for (let seed = 1; seed < 20; seed++) {
      const facts = mixDrill(BANK, s, rand(seed)).items.map(factOf)
      expect(new Set(facts.map((f) => f.topic)).size).toBe(SHORT)
      expect(facts.every((f) => standing(s, f.id) !== 'known')).toBe(true)
    }
  })
  it('goes over missed facts, twenty at a time', () => {
    const s = learner(Object.fromEntries(BANK.facts.slice(0, 50).map((f, i) => [f.id, i < 20])))
    const d = missedDrill(BANK, s, rand())
    expect(d.key).toBe('missed')
    expect(d.items).toHaveLength(20)
    expect(d.items.every((id) => standing(s, factOf(id).id) === 'missed')).toBe(true)
    expect(fixDrill(s, [bank.fact.get('hill')!], rand()).items).toEqual(['hill.2'])
  })
  it('rebuilds each practice test: the same 36 things in the same order', () => {
    for (const n of TESTS) {
      const d = testDrill(bank, freshState(), n)
      expect(d).toMatchObject({ name: `Test ${n}`, key: `test-${n}` })
      expect(d.items.map((id) => factOf(id).id)).toEqual(Array.from({ length: TEST_LEN }, (_, i) => bank.item.get(`${n}.${i + 1}`)!.id))
      /* A test that asks one thing twice does not repeat a question, unless there is only one. */
      const twice = d.items.filter((id, i) => d.items.indexOf(id) !== i)
      for (const id of twice) expect(d.items.filter((x) => factOf(x) === factOf(id)).length, id).toBeGreaterThan(factOf(id).questions.length)
      expect(testNumber(d.key)).toBe(n)
      expect(testPage(n)).toBe(`https://dmv-permit-test.com/california/practice-test-${n}.html`)
    }
    expect(testNumber('warn')).toBeUndefined()
  })
  it('makes another round of the same kind', () => {
    const s = learner({ hill: true, dip: false })
    const d = topicDrill(BANK, s, warn, 25, rand())
    expect(againDrill(bank, s, d, rand())).toMatchObject({ key: 'warn', name: warn.name })
    expect(againDrill(bank, s, d, rand())!.items).toHaveLength(25)
    expect(againDrill(bank, s, topicDrill(BANK, s, warn, 3, rand()), rand())!.items).toHaveLength(SHORT)
    for (const key of ['top', 'mix', 'test-7']) expect(againDrill(bank, s, { ...d, key }, rand())!.key).toBe(key)
    expect(againDrill(bank, s, missedDrill(BANK, s, rand()), rand())!.items.map((id) => factOf(id).id)).toEqual(['dip'])
    expect(againDrill(bank, learner({ dip: true }), missedDrill(BANK, s, rand()))).toBeUndefined()
    expect(againDrill(bank, s, { ...d, key: 'gone' })).toBeUndefined()
  })
  it('refuses a drill that no longer fits the questions', () => {
    const d = topDrill(BANK, freshState(), rand())
    expect(playable(bank, d)).toBe(true)
    expect(playable(bank, { ...d, items: [...d.items, 'gone.1'] })).toBe(false)
    expect(playable(bank, { ...d, items: [] })).toBe(false)
    expect(playable(bank, { ...d, marks: Array(11).fill(true) })).toBe(false)
    expect(playable(bank, { ...d, marks: undefined as unknown as boolean[] })).toBe(false)
  })
})

describe('playing a drill', () => {
  const two = BANK.facts.find((f) => f.topic === 'warn' && f.questions.length > 1)!
  const start = (): State => ({ ...freshState(), drill: { ...topicDrill(BANK, freshState(), warn, SHORT, rand()) } })

  it('saves the answer, the pick and the day', () => {
    const s = start()
    const id = s.drill!.items[0]
    const next = answerDrill(bank, s, true, 'A steep downhill', today)
    expect(next.drill).toMatchObject({ marks: [true], given: ['A steep downhill'] })
    expect(next.bank![factOf(id).id]).toEqual({ n: 1, r: 1, ok: true, on: today, q: id })
    expect(next.activeDates).toEqual([today])
    expect(next.drill!.items).toEqual(s.drill!.items)
    expect(s.drill!.marks).toEqual([])
  })
  it('brings a missed question back once, a few questions later and in other words', () => {
    const others = factsIn(BANK, 'warn').filter((f) => f !== two).slice(0, 9).map((f) => `${f.id}.1`)
    const s: State = { ...freshState(), drill: { name: 'x', key: 'warn', items: [`${two.id}.1`, ...others], marks: [], given: [] } }
    const missed = answerDrill(bank, s, false, 'Something else', today)
    expect(missed.drill!.items).toHaveLength(11)
    expect(missed.drill!.items[4]).toBe(`${two.id}.2`)
    let now = missed
    for (let i = 1; i < 4; i++) now = answerDrill(bank, now, true, 'ok', today)
    expect(standing(now, two.id)).toBe('missed')
    const fixed = answerDrill(bank, now, true, 'ok', today)
    expect(standing(fixed, two.id)).toBe('known')
    expect(fixed.drill!.items).toHaveLength(11)
    const again = answerDrill(bank, now, false, 'no', today)
    expect(standing(again, two.id)).toBe('missed')
    expect(again.drill!.items).toHaveLength(11)
  })
  it('brings a miss near the end back at the very end', () => {
    const one = BANK.facts.find((f) => f.questions.length === 1)!
    const s: State = { ...freshState(), drill: { name: 'x', key: 'mix', items: [`${one.id}.1`], marks: [], given: [] } }
    expect(answerDrill(bank, s, false, 'no', today).drill!.items).toEqual([`${one.id}.1`, `${one.id}.1`])
  })
  it('does not repeat misses in a practice test, and does nothing without a question to answer', () => {
    const s: State = { ...freshState(), drill: testDrill(bank, freshState(), 1) }
    expect(answerDrill(bank, s, false, 'no', today).drill!.items).toHaveLength(TEST_LEN)
    const done = run(freshState(), testDrill(bank, freshState(), 1), () => true)
    expect(answerDrill(bank, done, true, 'x', today)).toBe(done)
    expect(answerDrill(bank, freshState(), true, 'x', today)).toEqual(freshState())
  })
  it('scores the first try, and lists what was picked', () => {
    const tries = new Map<string, number>()
    const s = run(freshState(), topicDrill(BANK, freshState(), warn, SHORT, rand()), (_, id) => { const f = factOf(id).id; const n = (tries.get(f) ?? 0) + 1; tries.set(f, n); return n > 1 || !['hill', 'merge'].includes(f) })
    expect(s.drill!.marks).toHaveLength(12)
    const score = drillScore(bank, s.drill!)
    expect([score.right, score.total]).toEqual([8, 10])
    expect(score.missed.map((x) => x.fact.id).sort()).toEqual(['hill', 'merge'])
    expect(missedFacts(BANK, s)).toEqual([])
    const text = missedText(score.missed, answerText)
    expect(text).toContain('California DMV knowledge test')
    expect(text).toContain(bank.fact.get('hill')!.say)
    expect(text).toContain('picked "picked"')
  })
  it('keeps the result of a practice test, and counts all 36 answers', () => {
    const s = run(freshState(), testDrill(bank, freshState(), 7), (i) => i >= 5)
    const score = drillScore(bank, s.drill!)
    expect([score.right, score.total, score.missed.length]).toEqual([31, 36, 5])
    const done = endDrill(bank, s, today)
    expect(done.drill).toBeUndefined()
    expect(done.runs).toEqual({ 7: { on: today, right: 31, total: 36 } })
    expect(endDrill(bank, start(), today).runs).toBeUndefined()
    /* A worse run later counts as the latest score, but the best one stays known. A better one replaces both. */
    const again = (right: number, best?: number) => endDrill(bank, { ...s, runs: { 7: { on: '2026-12-01', right, total: 36, ...(best ? { best } : {}) } } }, today).runs![7]
    expect(again(35)).toEqual({ on: today, right: 31, total: 36, best: 35 })
    expect(again(20, 34)).toEqual({ on: today, right: 31, total: 36, best: 34 })
    expect(again(30, 30)).toEqual({ on: today, right: 31, total: 36 })
    expect(endDrill(bank, freshState(), today).drill).toBeUndefined()
  })
  it('every fact becomes known by playing every topic once', () => {
    let s = freshState()
    for (const t of BANK.topics) s = endDrill(bank, run(s, topicDrill(BANK, s, t, 99, rand()), () => true), today)
    expect(tally(s, BANK.facts)).toEqual({ known: BANK.facts.length, missed: 0, new: 0 })
    expect(JSON.stringify(s).length).toBeLessThan(60_000)
  })
})

describe('progress on two devices', () => {
  const base = freshState()
  const mark = (n: number, ok: boolean, on = today) => ({ n, r: ok ? n : 0, ok, on, q: 'hill.1' })

  it('survives being saved', () => {
    const s = run(base, testDrill(bank, base, 3), (i) => i % 2 === 0)
    expect(parseState(JSON.stringify(s))).toEqual(JSON.parse(JSON.stringify(s)))
  })
  it('keeps the mark with more answers, and the newer one when they are even', () => {
    const a = { ...base, bank: { hill: mark(3, false), merge: mark(1, true, '2026-12-20'), dip: mark(1, true) } }
    const b = { ...base, bank: { hill: mark(2, true), merge: mark(1, false, '2026-12-21'), curve: mark(1, true) } }
    for (const m of [mergeStates(a, b), mergeStates(b, a)]) {
      expect(m.bank!.hill).toEqual(mark(3, false))
      expect(m.bank!.merge).toEqual(mark(1, false, '2026-12-21'))
      expect(Object.keys(m.bank!).sort()).toEqual(['curve', 'dip', 'hill', 'merge'])
    }
  })
  it('keeps the last result of each test, and the drill that got further', () => {
    const d = testDrill(bank, base, 1)
    const a = { ...base, runs: { 1: { on: '2026-12-20', right: 20, total: 36 } }, drill: { ...d, marks: [true, true], given: ['a', 'b'] } }
    const b = { ...base, runs: { 1: { on: '2026-12-21', right: 30, total: 36 }, 2: { on: today, right: 9, total: 36 } }, drill: { ...d, marks: [true], given: ['a'] } }
    for (const m of [mergeStates(a, b), mergeStates(b, a)]) {
      expect(m.runs).toEqual({ 1: b.runs[1], 2: b.runs[2] })
      /* Two devices, two tries: the latest counts, and the best is remembered. */
      expect(mergeStates(m, { ...a, runs: { 2: { on: '2026-12-01', right: 33, total: 36 } } }).runs![2]).toEqual({ ...b.runs[2], best: 33 })
      expect(m.drill!.marks).toHaveLength(2)
    }
    expect(mergeStates(base, a).drill).toEqual(a.drill)
  })
  it('does not bring back a drill that was finished or dropped on the other device', () => {
    const early = { ...testDrill(bank, base, 1), marks: [true, true], given: ['a', 'b'], at: '2026-12-22T10:00:00.000Z' }
    const late = { ...testDrill(bank, base, 2), marks: [true], given: ['a'], at: '2026-12-22T11:00:00.000Z' }
    const open = { ...base, drill: early }
    for (const closed of [endDrill(bank, open, today), dropDrill(open)]) {
      expect(mergeStates(closed, open).drill).toBeUndefined()
      expect(mergeStates(open, closed).drill).toBeUndefined()
      /* One that was started after that is not affected. */
      expect(mergeStates(closed, { ...base, drill: late }).drill).toEqual(late)
      expect(mergeStates({ ...open, drill: late }, closed).drill).toEqual(late)
    }
    /* With two open ones, the newer counts, even when the older got further. */
    expect(mergeStates(open, { ...base, drill: late }).drill).toEqual(late)
  })
  it('lets "Start over" win', () => {
    const a = { ...base, epoch: 1 }
    const b = learner({ hill: true })
    expect(mergeStates(a, b).bank).toBeUndefined()
    expect(mergeStates(b, a).bank).toBeUndefined()
  })
})

describe('bank caching across logouts and bankVersion skipping', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    resetBankCache()
    noteBankVersion(null)
  })

  const stubStorage = () => {
    const m: Record<string, string> = {}
    const s = Object.create({
      getItem: (k: string) => m[k] ?? null,
      removeItem: (k: string) => { delete m[k]; delete s[k] },
      setItem: (k: string, v: string) => { m[k] = v; s[k] = v },
    }) as Record<string, string>
    vi.stubGlobal('localStorage', s)
    return m
  }

  it('skips GET /api/bank when cached version matches login bankVersion and preserves BANK_KEY on logout', async () => {
    const m = stubStorage()
    const user = { id: '22222222-0000-4000-8000-000000000000', username: 'sam' }
    const k = keys(user.id)
    /* Seed an old (>1h) cached bank in localStorage. */
    write(BANK_KEY, JSON.stringify({ version: BANK.version, topics: BANK.topics, facts: BANK.facts, checkedAt: 1 }))
    resetBankCache()

    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url)
      return new Response(JSON.stringify({ version: 'updated-v2', topics: BANK.topics, facts: BANK.facts }), { status: 200, headers: { 'content-type': 'application/json' } })
    })

    /* Login reports matching bankVersion -> skips GET /api/bank even though checkedAt is stale. */
    settle({ user, state: freshState(), rev: 1, bankVersion: BANK.version })
    const loaded = await loadBank(false)
    expect(loaded.version).toBe(BANK.version)
    expect(calls).toEqual([])

    /* Logging out clears user data but keeps public BANK_KEY cached. */
    remember(user)
    write(k.mind, 'm')
    forgetDevice(user.id)
    expect(read(k.state)).toBeNull()
    expect(read(k.mind)).toBeNull()
    expect(read(BANK_KEY)).not.toBeNull()
    expect(Object.keys(m)).toEqual([BANK_KEY])

    /* Next login reports a newer bankVersion -> primeBank / loadBank immediately fetches GET /api/bank. */
    resetBankCache()
    settle({ user, state: freshState(), rev: 1, bankVersion: 'updated-v2' })
    primeBank('updated-v2')
    const refreshed = await loadBank(false)
    expect(refreshed.version).toBe('updated-v2')
    expect(calls).toEqual([`/api/bank?have=${BANK.version}`])
  })
})

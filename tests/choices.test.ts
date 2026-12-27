import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BANK } from '../bank/index.ts'
import { QUESTIONS } from '../src/data'
import type { McQ, PickQ, Question } from '../src/data'
import { newSeed } from '../src/lib/engine'
import { QuestionCard } from '../src/ui/QuestionCard'

/* Drives and coaching number their questions, and the number decides how the answers are mixed. Neighboring numbers once gave
   nearly the same mix, so the right answer was the last one in every drive. These tests look at the cards the way a learner sees them. */
const EVERY = [...QUESTIONS, ...BANK.facts.flatMap((f) => f.questions)] as Question[]
const three = EVERY.filter((q): q is McQ => q.kind === 'mc' && q.a.length === 3)
const pictures = EVERY.filter((q): q is PickQ => q.kind === 'pick')
const html = (q: Question, seed?: number) => renderToStaticMarkup(createElement(QuestionCard, { q, seed, onAnswer: () => {} }))
const plain = (t: string) => t.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const words = (q: Question, seed?: number) => [...html(q, seed).matchAll(/<button[^>]*class="plate[^"]*"[^>]*>(.*?)<\/button>/g)].map((m) => plain(m[1]))
/** Where the right answer of this question stands, counted from 0. The first one written down is the right one. */
const place = (q: McQ, seed?: number) => { const at = words(q, seed).indexOf(q.a[0]); expect(at, `${q.id}: ${q.a[0]}`).toBeGreaterThanOrEqual(0); return at }
/** The places in a round of questions that starts to count at `start`. */
const round = (start: number, length: number) => Array.from({ length }, (_, i) => place(three[(start + 7 * i) % three.length], start + i))
const count = (places: number[], n = 3) => Array.from({ length: n }, (_, p) => places.filter((x) => x === p).length)
const longestRun = (places: number[]) => places.reduce(([best, now], p, i) => { const n = i && places[i - 1] === p ? now + 1 : 1; return [Math.max(best, n), n] }, [0, 0])[0]

describe('the places of the answers', () => {
  it('has plenty of questions to look at', () => { expect(three.length).toBeGreaterThan(300); expect(pictures.length).toBeGreaterThan(5) })

  it.each([0, 1, 2, 500, 40_000, 123_456_789, 2 ** 31 - 100])('spreads the right answer over all three in a round that starts at %i', (start) => {
    const places = round(start, 60)
    for (const n of count(places)) { expect(n, places.join('')).toBeGreaterThanOrEqual(9); expect(n, places.join('')).toBeLessThanOrEqual(33) }
    expect(longestRun(places), places.join('')).toBeLessThanOrEqual(9)
  })

  it('is fair over many rounds, also for the first question of each', () => {
    const rounds = Array.from({ length: 300 }, (_, i) => round(i * 7_000_003, 4))
    for (const at of [0, 1, 2, 3]) for (const n of count(rounds.map((r) => r[at]))) { expect(n).toBeGreaterThan(70); expect(n).toBeLessThan(130) }
    /* What comes next does not follow from what came before. */
    for (const before of [0, 1, 2]) { const next = count(rounds.filter((r) => r[0] === before).map((r) => r[1])), all = next[0] + next[1] + next[2]; for (const n of next) expect(n / all).toBeGreaterThan(0.2) }
  })

  it('moves the right picture around too', () => {
    const places = Array.from({ length: 200 }, (_, i) => { const q = pictures[i % pictures.length], shown = [...html(q, i).matchAll(/data-option="([^"]*)"/g)].map((m) => m[1]); return { n: shown.length, at: 'id' in q.options[0] ? shown.indexOf(q.options[0].id) : -1 } }).filter((p) => p.n === 4 && p.at >= 0)
    expect(places.length).toBeGreaterThan(50)
    for (const n of count(places.map((p) => p.at), 4)) expect(n / places.length).toBeGreaterThan(0.12)
  })

  it('keeps the order when the learner goes back to the rule and returns', () => {
    for (const q of three.slice(0, 40)) for (const seed of [1, 77, 1_999_999_999]) expect(words(q, seed)).toEqual(words(q, seed))
  })

  it('shows every answer once', () => {
    for (const [i, q] of three.entries()) expect([...words(q, i)].sort()).toEqual([...q.a].sort())
  })

  it('starts every round somewhere else', () => {
    const starts = Array.from({ length: 200 }, newSeed)
    expect(new Set(starts).size).toBeGreaterThan(195)
    expect(starts.every((s) => Number.isInteger(s) && s >= 0 && s < 2 ** 31)).toBe(true)
    expect(new Set(starts.map((s) => round(s, 12).join(''))).size).toBeGreaterThan(190)
  })
})

import { describe, expect, it } from 'vitest'
import { BANK } from '../bank'
import { Brain, DAY } from '../src/brain/brain'
import { Coach, MOVES, PLAN, Q_LAYERS, S_SIZE } from '../src/brain/coach'
import type { Turn } from '../src/brain/coach'
import { buildCourse } from '../src/brain/course'
import { newMind } from '../src/brain/mind'
import { Values } from '../src/brain/net'
import { unpackHalf } from '../src/brain/pack'
import { normal, seeded } from '../src/brain/rand'
import { Learner, POLICIES, live, withNetwork } from '../src/brain/sim'
import { WEIGHTS } from '../src/brain/weights'

const course = buildCourse(BANK), T0 = Date.UTC(2027, 0, 4, 16), TEST = T0 + 5 * DAY
const trained = WEIGHTS.values ? unpackHalf(WEIGHTS.values) : undefined
const random = (seed: number, size: number) => { const v = new Values(Q_LAYERS, seeded(seed)), r = seeded(seed + 9); return v.p.w.map((w) => (size ? size * normal(r) : w)) }

interface Asked { unit: number; ok: boolean; at: number; move: number }
/** Plays one sitting in which this share of the answers is right. */
const play = (weights: Float32Array | undefined, seed: number, count: number, right: number): Asked[] => {
  const r = seeded(seed), brain = new Brain(course, undefined, true), coach = new Coach(brain, weights, seeded(seed + 1)), out: Asked[] = []
  coach.patience = 60_000
  let at = T0
  for (let k = 0; k < count; k++) {
    const d = coach.decide(at, TEST)!, ok = r() < right, ms = 6000 + 6000 * r()
    at += ms
    expect(brain.observe({ at, about: course.units[d.unit].id, q: 'q', kind: 'mc', chars: 110, hour: 12, ok, ms, taught: d.move === 3, move: d.move }, TEST)).not.toBeNull()
    at += ok ? 2500 : 8000
    out.push({ unit: d.unit, ok, at, move: d.move })
  }
  return out
}
/** Checks the promises about repeats from the outside, without using the coach's own rules. */
const checkLimits = (list: Asked[]) => {
  const last = new Map<number, number>(), missed = new Set<number>()
  let sameTopic = 0
  list.forEach((a, k) => {
    const before = last.get(a.unit), u = course.units[a.unit]
    if (before !== undefined) {
      const between = k - before - 1, b = list[before]
      if (!b.ok) expect(between).toBeGreaterThanOrEqual(5)
      else if (missed.has(a.unit)) expect(between).toBeGreaterThanOrEqual(12)
      else { expect(between).toBeGreaterThanOrEqual(25); expect(a.at - b.at).toBeGreaterThanOrEqual(10 * 60_000) }
    }
    if (!a.ok) missed.add(a.unit)
    last.set(a.unit, k)
    for (const g of u.groups) expect(list.slice(Math.max(0, k - 9), k + 1).filter((x) => course.units[x.unit].groups.includes(g)).length).toBeLessThanOrEqual(3)
    sameTopic = k && course.units[list[k - 1].unit].topic === u.topic ? sameTopic + 1 : 1
    expect(sameTopic).toBeLessThanOrEqual(4)
  })
}
const different = (list: Asked[]) => new Set(list.map((a) => a.unit)).size

describe('what the coach may ask', () => {
  it('keeps its limits on repeats with random weights, however wild', () => {
    for (const size of [0, 1, 5]) for (let s = 1; s <= 3; s++) for (const right of [0.5, 0.8]) { const list = play(random(s, size), s * 31, 60, right); checkLimits(list); if (right >= 0.8) expect(different(list)).toBeGreaterThanOrEqual(45) }
  })
  it('keeps them with the trained weights, and asks about many different things', () => {
    for (let s = 1; s <= 8; s++) { const list = play(trained, s * 17, 60, 0.8); checkLimits(list); expect(different(list)).toBeGreaterThanOrEqual(45) }
  })
  it('always finds something to ask, even late in a long sitting about one topic', () => {
    const small = buildCourse({ topics: BANK.topics.slice(0, 1), facts: BANK.facts.filter((f) => f.topic === BANK.topics[0].id).slice(0, 6) }), brain = new Brain(small, undefined, true), coach = new Coach(brain, trained, seeded(3))
    let at = T0
    for (let k = 0; k < 40; k++) { const d = coach.decide(at, TEST); expect(d).not.toBeNull(); at += 9000; brain.observe({ at, about: small.units[d!.unit].id, q: 'q', kind: 'mc', chars: 90, hour: 12, ok: true, ms: 6000 }, TEST) }
  })
  it('never shows the rule first more than once in three questions', () => {
    for (let s = 1; s <= 6; s++) { const list = play(random(s, 1), s, 60, 0.6); list.forEach((_, k) => expect(list.slice(k, k + 3).filter((a) => a.move === 3).length).toBeLessThanOrEqual(1)) }
  })
  it('never picks a strategy that has nothing to work with', () => {
    const brain = new Brain(course, undefined, true)
    for (let s = 0; s < 30; s++) { const c = new Coach(brain, random(s, 3), seeded(s)), d = c.decide(T0, TEST, s % 2)!; expect(d.offers[d.move]).not.toBeNull(); expect(d.offers[0]).toBeNull(); expect(d.offers[1]).toBeNull(); expect(d.offers[d.move]!.unit).toBe(d.unit) }
  })
})

describe('the Q-network', () => {
  const coach = () => new Coach(new Brain(course, undefined, true), random(4, 0.3), seeded(1))
  const r = seeded(12), s = Float32Array.from({ length: S_SIZE }, () => r()), next = Float32Array.from({ length: S_SIZE }, () => r())
  it('aims at the reward plus the best open strategy, chosen by one copy and valued by the other', () => {
    const c = coach(), steady = random(8, 0.3), open = MOVES.map((_, m) => m === 2 || m === 5), turn: Turn = { s, move: 1, reward: 0.7, next, open, end: false }
    const mine = c.worth(next), pick = mine[2] > mine[5] ? 2 : 5, target = 0.7 + PLAN.future * c.worth(next, steady)[pick]
    expect(c.lesson([turn], steady)).toBeCloseTo(Math.abs(c.worth(s)[1] - target), 5)
    expect(c.lesson([{ ...turn, end: true, open: [] }], steady)).toBeCloseTo(Math.abs(c.worth(s)[1] - 0.7), 5)
  })
  it('starts from the immediate gain when it is untrained', () => {
    const c = new Coach(new Brain(course, undefined, true), undefined, seeded(2)), d = c.decide(T0, TEST, 0)!
    const best = Math.max(...d.values.filter((_, m) => d.offers[m]))
    expect(d.values[d.move]).toBe(best)
    expect(Array.from(c.values.run(d.s).at(-1)!)).toEqual(d.values)
  })
  it('learns from rewards', () => {
    const c = coach(), turns: Turn[] = Array.from({ length: 40 }, (_, k) => ({ s, move: k % 8, reward: k % 8 === 6 ? 1 : 0, next, open: [], end: true }))
    for (let k = 0; k < 200; k++) { c.lesson(turns, c.values.p.w); c.values.p.step(0.005) }
    const v = c.worth(s)
    expect(v[6]).toBeGreaterThan(0.9); expect(Math.max(...v.filter((_, m) => m !== 6))).toBeLessThan(0.1)
  })
  it('counts lost study time when someone stops early', () => {
    const c = coach(), d = c.decide(T0, TEST, 0)!, given = c.reward(d, 0.01, 12)
    c.stop(100)
    expect(c.turns.at(-1)!.reward).toBeCloseTo(given - 100 * PLAN.second, 6); expect(c.turns.at(-1)!.end).toBe(true); expect(c.open).toBeUndefined()
  })
  it('learns from one learner so gently that the ranking of strategies stays put', () => {
    /* Live rewards are only estimates. Ten times this rate once cost points. */
    const brain = new Brain(course, undefined, true), c = new Coach(brain, trained, seeded(5)), r = seeded(6)
    let at = T0, worst = 0
    const before = c.values.p.w.slice()
    for (let k = 0; k < 150; k++) { const d = c.decide(at, TEST)!, ok = r() < 0.7; at += 9000; const step = brain.observe({ at, about: course.units[d.unit].id, q: 'q', kind: 'mc', chars: 100, hour: 12, ok, ms: 7000, move: d.move, taught: d.move === 3 }, TEST)!; c.reward(d, step.gain, 12); c.study(); if (k > 100) { const now = c.worth(d.s), then = c.worth(d.s, before), open = now.map((_, m) => m).filter((m) => d.offers[m]), shift = open.map((m) => now[m] - then[m]); worst = Math.max(worst, Math.max(...shift) - Math.min(...shift)) } }
    expect(c.values.p.w).not.toEqual(before)
    expect(worst).toBeLessThan(0.1)
  })
  it('uses the shipped weights in a new mind', () => {
    const m = newMind(BANK)
    if (trained) expect(Array.from(m.coach.values.p.w.slice(0, 50))).toEqual(Array.from(trained.slice(0, 50)))
    expect(m.coach.decide(T0, TEST)).not.toBeNull()
  })
})

describe('practice pays off', () => {
  it('raises the score on test day, also after four days off', () => {
    const rise: number[] = []
    for (let s = 0; s < 6; s++) {
      const who = new Learner(course, seeded(s)), brain = new Brain(course, undefined, true), coach = new Coach(brain, trained, seeded(s)), test = T0 + 9 * DAY, before = who.exam(T0, 29).score
      coach.patience = 240_000
      for (let day = 0; day < 5; day++) {
        let at = T0 + day * DAY
        who.sit(at)
        for (let k = 0; k < 80; k++) { const d = coach.decide(at, test, 0)!, got = who.answer(d.unit, 'mc', 100, at, d.move === 3); at += got.ms; brain.observe({ at, about: course.units[d.unit].id, q: 'q', kind: 'mc', chars: 100, hour: 12, move: d.move, taught: d.move === 3, ...got }, test); at += got.dwell + 1000 }
      }
      rise.push(who.exam(test, 29).score - before)
    }
    expect(Math.min(...rise)).toBeGreaterThan(0.3); expect(rise.reduce((a, b) => a + b, 0) / rise.length).toBeGreaterThan(2.5)
  }, 30_000)
  const run = (policy: () => ReturnType<typeof withNetwork>, seeds: number[]) => seeds.map((s) => live(course, s, policy(), (b) => new Coach(b, trained, seeded(s)), 29, { estimate: true }))
  const seeds = Array.from({ length: 10 }, (_, k) => 8000 + k), mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length
  it('beats the tests in order and random questions, for the same learners with the same time', () => {
    const coach = run(() => withNetwork(0), seeds), order = run(POLICIES['tests in order'], seeds), random = run(POLICIES.random, seeds)
    expect(mean(coach.map((x) => x.score))).toBeGreaterThan(mean(order.map((x) => x.score)) + 0.3)
    expect(mean(coach.map((x) => x.score))).toBeGreaterThan(mean(random.map((x) => x.score)) + 0.8)
    expect(mean(coach.map((x) => x.score - x.before))).toBeGreaterThan(1.5)
  }, 30_000)
})

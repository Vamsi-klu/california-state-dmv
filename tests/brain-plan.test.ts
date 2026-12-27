import { describe, expect, it } from 'vitest'
import { BANK } from '../bank'
import { Brain, DAY, GUESS, SLIP, examSlip } from '../src/brain/brain'
import type { Answer } from '../src/brain/brain'
import { Coach } from '../src/brain/coach'
import { buildCourse } from '../src/brain/course'
import { evenDraws } from '../src/brain/exam'
import { newMind } from '../src/brain/mind'
import { normal, seeded } from '../src/brain/rand'
import { Learner, OTHER_WORLD, SHARES, WORLD, live, withNetwork } from '../src/brain/sim'
import type { World } from '../src/brain/sim'
import * as data from '../src/data'
import * as engine from '../src/lib/engine'
import { week } from '../scripts/train/week'

const course = buildCourse(BANK), N = course.units.length, T0 = Date.UTC(2027, 0, 4, 16), MINUTE = 60_000
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length
const answer = (about: string, at: number, ok: boolean, more: Partial<Answer> = {}): Answer => ({ at, about, q: 'q', kind: 'mc', chars: 100, ok, hour: 9, ...more })
const brain = () => new Brain(course, undefined, true), id = (i: number) => course.units[i].id
const rules = [...course.rules].filter(([rule]) => !course.index.has(rule)), big = rules.find(([, units]) => units.length === 4)!

describe('the plan', () => {
  const looks = (world: World, from: number, count: number, hide?: 'shown' | 'both') => Array.from({ length: count }, (_, i) => week({ engine, data }, course, from + i, { world, hide }))
  const honest = (all: ReturnType<typeof looks>) => all[0].map((_, d) => ({
    off: mean(all.map((l) => l[d].said.pass - l[d].true.pass)), inside: mean(all.map((l) => (l[d].true.pass >= l[d].said.low && l[d].true.pass <= l[d].said.high ? 1 : 0))),
  }))
  it('says what is true after every day', () => {
    for (const day of honest(looks(WORLD, 8100, 48))) { expect(Math.abs(day.off)).toBeLessThan(0.08); expect(day.inside).toBeGreaterThanOrEqual(0.72) }
  }, 60_000)
  it('stays close for learners it was not made for', () => {
    /* It is too hopeful for them, most of all right after the revision day. The range has to make up for that. */
    for (const day of honest(looks(OTHER_WORLD, 8300, 48))) { expect(Math.abs(day.off)).toBeLessThan(0.15); expect(day.inside).toBeGreaterThanOrEqual(0.7) }
  }, 60_000)
  it('would be far off if it did not know about the cards', () => { expect(honest(looks(WORLD, 8100, 16, 'both'))[2].off).toBeGreaterThan(0.12) }, 60_000)
})

describe('a rule card before the question', () => {
  const test = T0 + 6 * DAY
  it('does not make right answers count as earlier knowledge', () => {
    /* 4 of 5 right is what a card usually brings. Facts from other rules then stay where they were. */
    const cards = brain(), plain = brain(), far = Array.from({ length: N }, (_, i) => i).filter((i) => !rules.slice(0, 30).some(([, units]) => units.includes(i)))
    rules.slice(0, 30).forEach(([rule], k) => { const a = answer(rule, T0 + k * 30_000, k % 5 !== 2); cards.observe({ ...a, taught: true, shown: 60 }, test); plain.observe(a, test) })
    const know = (b: Brain) => mean(far.map((i) => b.know(i, test)))
    expect(Math.abs(know(cards) - know(brain()))).toBeLessThan(0.04); expect(know(plain) - know(cards)).toBeGreaterThan(0.1)
  })
  it('teaches every fact of the rule, not only the one that was asked', () => {
    const b = brain(), before = big[1].map((i) => b.know(i, T0))
    b.observe(answer(big[0], T0, true, { taught: true, shown: 60 }), test)
    big[1].forEach((i, k) => expect(b.know(i, T0)).toBeGreaterThan(before[k] + 0.15))
  })
  it('counts the time between card and question, and can do without it', () => {
    const after = (more: Partial<Answer>) => { const b = brain(); b.observe(answer(id(0), T0, true, { taught: true, ...more }), test); return b.know(0, test) }
    /* Remembering after a few minutes says and does more than repeating right away. */
    expect(after({ shown: 180 })).toBeGreaterThan(after({ shown: 0 }) + 0.02)
    expect(after({})).toBe(after({ shown: 20 })); expect(after({ move: 3 })).toBe(after({ move: 3, shown: 0 }))
  })
  it('expects fewer right answers the longer ago the card was read', () => {
    const b = brain()
    expect(b.shown(0, T0, 'mc', 0)).toBeGreaterThan(b.shown(0, T0, 'mc', 120)); expect(b.shown(0, T0, 'mc', 120)).toBeGreaterThan(b.chance(0, T0))
  })
})

describe('a revision card', () => {
  const test = T0 + 6 * DAY, [one, other] = rules.filter(([, units]) => units.length > 1)
  /** Both rules were studied on the first day. On the fourth they are on one card, and only the first gets a question. */
  const after = (card?: string[], at = T0 + 3 * DAY, b = brain()) => {
    for (const [rule] of [one, other]) b.observe(answer(rule, T0, true, { taught: true, shown: 60 }), test)
    b.observe(answer(one[0], at, true, { taught: true, shown: 20, ...(card ? { card } : {}) }), test)
    return b
  }
  it('is practice for its other rules too', () => {
    const told = after([other[0]]), silent = after()
    for (const i of other[1]) { expect(told.know(i, test)).toBeGreaterThan(silent.know(i, test) + 0.05); expect(told.traces[i]!.at).toBe(T0 + 3 * DAY - 20_000) }
    /* It was no answer, so it counts as none. */
    expect(told.n).toBe(silent.n); expect(told.traces[other[1][0]]).toMatchObject({ n: 1, r: 1, ok: true })
    expect(told.exam(test, 29).pass).toBeGreaterThan(silent.exam(test, 29).pass)
  })
  it('counts once, also when a test asks about its rules a few minutes later', () => {
    const at = T0 + 3 * DAY, [rule, units] = other
    /* The question comes ten minutes after the card. Whether it says so or not, what the card taught is in already. A second look at the card would be more. */
    const asked = (more: Partial<Answer>) => { const b = after([rule]); b.observe(answer(rule, at + 10 * MINUTE, true, { silent: true, ...more }), test); return mean(units.map((i) => b.know(i, test))) }
    const once = asked({ taught: true, shown: 620 }), plain = asked({}), twice = asked({ taught: true, shown: 120 })
    expect(Math.abs(once - plain)).toBeLessThan(0.03); expect(twice).toBeGreaterThan(once + 0.01)
  })
  it('leaves alone what was never asked, and what was practiced later', () => {
    const never = rules.find(([, units]) => !units.some((i) => one[1].includes(i) || other[1].includes(i)))!
    expect(never[1].every((i) => after([never[0], 'gone']).traces[i] === undefined)).toBe(true)
    const late = brain(); late.observe(answer(other[0], T0 + 4 * DAY, true, { taught: true, shown: 60 }), test)
    const was = structuredClone(other[1].map((i) => late.traces[i]))
    late.observe(answer(one[0], T0 + 3 * DAY, true, { taught: true, shown: 20, card: [other[0]] }), test)
    expect(other[1].filter((i) => !one[1].includes(i)).map((i) => late.traces[i])).toEqual(was.filter((_, k) => !one[1].includes(other[1][k])))
  })
})

describe('the real exam', () => {
  it('saves everybody the same few slips, also those who make many', () => {
    /* Someone twice as careless as most stays that way. Being rested does not halve it. */
    expect(examSlip(0)).toBeCloseTo(SLIP.mc - 0.03, 9); expect(examSlip(Math.log(2))).toBeCloseTo(2 * SLIP.mc - 0.03, 9)
    expect(examSlip(-9)).toBe(0.02); expect(examSlip(9)).toBe(0.3)
  })
})

describe('a miss costs memory', () => {
  it('drops further with every miss in a row', () => {
    const b = brain(), test = T0 + 9 * DAY, known: number[] = []
    ;[true, false, false, false].forEach((ok, k) => { b.observe(answer(id(100), T0 + k * DAY, ok), test); known.push(b.know(100, test)) })
    expect(known[1]).toBeLessThan(known[0] - 0.08); expect(known[2]).toBeLessThan(known[1]); expect(known[3]).toBeLessThan(known[2])
    expect(known[3]).toBeLessThan(0.65)
  })
  it('is right about things that were missed again and again', () => {
    const said: number[] = [], real: number[] = []
    for (let s = 8500; s < 8530; s++) {
      let last: [Brain, Learner, number] | undefined
      live(course, s, withNetwork(0), (b) => new Coach(b, undefined, seeded(s)), 29, { estimate: true, answer: (_a, b, who, test) => { last = [b, who, test] } })
      const [b, who, test] = last!
      b.traces.forEach((t, i) => { if (t && !t.ok && t.n - t.r > 1) { said.push(b.know(i, test)); real.push((who.worth(i, test) / course.units[i].weight - GUESS.mc) / (0.95 - GUESS.mc)) } })
    }
    expect(said.length).toBeGreaterThan(60); expect(Math.abs(mean(said) - mean(real))).toBeLessThan(0.12)
  }, 60_000)
})

describe('several devices', () => {
  const test = T0 + 7 * DAY
  it('lets the newer answer stand when an older one arrives late', () => {
    for (const newer of [true, false]) {
      const b = brain()
      b.observe(answer(id(5), T0 + 3 * DAY, newer), test); b.observe(answer(id(6), T0 + 3 * DAY + MINUTE, true), test)
      const before = b.traces[5]!, { sitting, recent } = structuredClone({ sitting: b.sitting, recent: b.recent }), was = b.know(5, test), step = b.observe(answer(id(5), T0, !newer), test)!
      expect(b.traces[5]).toMatchObject({ k: before.k, m: before.m, at: before.at, ok: newer, run: before.run, pos: before.pos, n: 2, r: 1 })
      expect(b.know(5, test)).toBe(was); expect(step.gain).toBe(0); expect(b.n).toBe(3)
      expect(b.sitting).toEqual(sitting); expect(b.recent).toEqual(recent); expect(b.born).toBe(T0)
    }
  })
  it('still learns from an older answer about something else', () => {
    const b = brain()
    b.observe(answer(id(5), T0 + 3 * DAY, true), test)
    const was = b.know(9, test)
    b.observe(answer(id(9), T0 + DAY, true), test)
    expect(b.know(9, test)).toBeGreaterThan(was + 0.1); expect(b.traces[9]!.at).toBe(T0 + DAY); expect(b.sitting.last).toBe(T0 + 3 * DAY)
  })
  it('does not stay locked after a clock ran ahead', () => {
    const { brain: b, coach } = newMind(BANK), ahead = T0 + 40 * DAY
    for (let i = 0; i < 60; i++) b.observe(answer(id(i), ahead + i * 20_000, true), test)
    /* The clock is right again, and practice goes on now. */
    coach.decide(T0, test)
    expect(Math.max(...b.traces.map((t) => t?.at ?? 0), b.sitting.last, b.sitting.start, b.born)).toBeLessThanOrEqual(T0)
    expect(coach.allowed(3, T0 + 4 * 3600_000)).toBe(true)
    b.observe(answer(id(3), T0 + MINUTE, false), test, { learn: false })
    expect(b.traces[3]!.ok).toBe(false)
    /* The same when the next thing is an answer and not a decision, or when the app says what time it is. */
    for (const how of [{ learn: false }, { now: T0 + MINUTE }]) { const c = brain(); c.observe(answer(id(3), ahead, true), test); c.observe(answer(id(3), T0 + MINUTE, false), test, how); expect(c.traces[3]).toMatchObject({ ok: false, at: T0 + MINUTE }) }
    const late = brain(); late.observe(answer(id(3), ahead, true), test, { now: T0 }); expect(late.traces[3]!.at).toBe(T0)
  })
})

describe('what is counted, and what is not', () => {
  const test = T0 + 7 * DAY
  it('lets the network see a break', () => {
    const gap = (hours: number) => { const b = new Brain(course); b.observe(answer(id(1), T0, true), test); b.observe(answer(id(2), T0 + hours * 3600_000, true), test, { learn: false }); return b.memo(b.pending!)[5] }
    expect(gap(0.01)).toBeLessThan(gap(0.3)); expect(gap(0.3)).toBeLessThan(gap(3)); expect(gap(3)).toBeLessThan(gap(100)); expect(gap(100)).toBeLessThan(1.3)
    const b = new Brain(course); b.observe(answer(id(1), T0, true), test, { learn: false }); expect(b.memo(b.pending!)[5]).toBe(0)
  })
  it('does not take an admitted guess for carelessness', () => {
    const b = brain()
    b.observe(answer(id(0), T0, true), test); b.observe(answer(id(0), T0 + 3600_000, true), test)
    const care = { ...b.care }
    b.observe(answer(id(0), T0 + 7200_000, true, { guessed: true, move: 1 }), test)
    expect(b.care).toEqual(care)
    b.observe(answer(id(0), T0 + 9000_000, false), test)
    expect(b.care.mean).toBeGreaterThan(care.mean)
  })
  it('counts other right answers for more from someone who admits guesses', () => {
    const after = (guessed: boolean) => { const b = brain(); for (let i = 0; i < 30; i++) b.observe(answer(id(i), T0 + i * 20_000, true, { move: 2, guessed: guessed && i % 2 === 0 }), test); b.ability = { mean: 0, v: 0.5 }; b.topics.forEach((t) => { t.mean = 0 }); return b.observe(answer(id(60), T0 + 3600_000, true, { move: 2 }), test)!.given }
    expect(after(true)).toBeGreaterThan(after(false) + 0.03)
  })
  it('does not blame explanations that were never given', () => {
    const learn = (silent: boolean) => { const b = brain(); for (let i = 0; i < 14; i++) b.observe(answer(id(i), T0 + i * 20_000, false, { silent }), test); for (let i = 0; i < 14; i++) b.observe(answer(id(i), T0 + DAY + i * 20_000, false, { silent }), test); return b.learn }
    expect(learn(true)).toEqual({ mean: 0, v: brain().learn.v }); expect(learn(false).mean).toBeLessThan(-0.1)
  })
  it('expects more mistakes in exam-level questions', () => {
    const b = brain()
    expect(b.chance(0, T0, 'mc', true)).toBeLessThan(b.chance(0, T0)); expect(b.chance(0, T0)).toBeCloseTo(GUESS.mc + (1 - SLIP.mc - GUESS.mc) * b.know(0, T0), 9)
  })
})

describe('the draws behind the forecast', () => {
  it('lean to no side', () => {
    for (const n of [8, 40]) for (const x of evenDraws(n, 22)) { expect(Math.abs(mean([...x]))).toBeLessThan(1e-9); expect(mean([...x].map((v) => v * v))).toBeCloseTo(1, 9) }
    for (let s = 0; s < 6; s++) {
      const b = brain(), r = seeded(s + 40)
      b.ability.mean = normal(r)
      for (let k = 0; k < 40 * s; k++) b.observe(answer(id(Math.floor(r() * N)), T0 + k * 40_000, r() < 0.75, { ms: 7000 }), T0 + 3 * DAY)
      const few = b.exam(T0 + 3 * DAY, 29), many = b.exam(T0 + 3 * DAY, 29, 1500)
      expect(Math.abs(few.pass - many.pass)).toBeLessThan(0.012); expect(Math.abs(few.score - many.score)).toBeLessThan(0.06)
      expect(Math.abs(few.low - many.low)).toBeLessThan(0.12); expect(Math.abs(few.high - many.high)).toBeLessThan(0.12)
    }
  })
})

describe('a break', () => {
  /* Someone whose answers are exactly as good as predicted, at a steady pace. With `tires`, they get worse and slower after 20 questions. */
  const sitting = (seed: number, tires: boolean) => {
    const b = brain(), r = seeded(seed * 7 + 1), test = T0 + 5 * DAY
    let at = T0, alarm = false
    b.ability.mean = 0.5
    for (let k = -60; k < 60; k++) {
      if (k === 0) at += 3 * 3600_000
      const i = Math.floor(r() * N), f = tires ? Math.max(0, k - 20) / 20 : 0, ok = r() < b.predict(i, at, 'mc').p - 0.25 * f, ms = 7700 * Math.exp(0.38 * normal(r)) * (1 + 0.4 * f)
      at += ms; b.observe(answer(id(i), at, ok, { ms }), test); at += 4000
      if (k >= 0 && b.tired) alarm = true
    }
    return alarm ? 1 : 0
  }
  it('is hardly ever advised to someone who is not tired, and mostly to someone who is', () => {
    const seeds = Array.from({ length: 80 }, (_, s) => s)
    expect(mean(seeds.map((s) => sitting(s, false)))).toBeLessThanOrEqual(0.1); expect(mean(seeds.map((s) => sitting(s, true)))).toBeGreaterThan(0.7)
  }, 60_000)
})

describe('the made-up learners', () => {
  it('get the types of questions that the course really has', () => {
    const real = new Map<string, number>(), handbook = course.units.filter((u) => data.CONCEPT.has(u.id) && !BANK.facts.some((f) => f.id === u.id)).map((u) => data.CONCEPT.get(u.id)!.questions)
    const sets = [...BANK.facts.map((f) => f.questions), ...handbook]
    let mc = 0, hard = 0
    for (const qs of sets) for (const q of qs) { real.set(q.kind, (real.get(q.kind) ?? 0) + 1 / qs.length / sets.length); if (q.kind === 'mc') { mc += 1 / qs.length; if (q.hard) hard += 1 / qs.length } }
    expect(SHARES.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1, 6)
    for (const x of SHARES) expect(Math.abs(x.share - (real.get(x.kind) ?? 0)), x.kind).toBeLessThan(0.02)
    expect(Math.abs(SHARES[0].hard - hard / mc)).toBeLessThan(0.02)
  })
  it('are never harmed by a card or a test', () => {
    for (const world of [WORLD, OTHER_WORLD]) for (let s = 0; s < 10; s++) {
      const who = new Learner(course, seeded(s), world), r = seeded(s + 70), test = T0 + 6 * DAY
      let at = T0
      who.sit(at)
      for (let k = 0; k < 60; k++) {
        at += (r() < 0.1 ? 600 : 1) * MINUTE * r()
        const [, units] = rules[Math.floor(r() * rules.length)], before = units.map((i) => who.worth(i, test))
        if (r() < 0.5) who.read(units, at); else who.answer(units[0], 'mc', 100, at, false, { silent: true })
        units.forEach((i, j) => expect(who.worth(i, test)).toBeGreaterThanOrEqual(before[j] - 1e-9))
      }
    }
  })
})

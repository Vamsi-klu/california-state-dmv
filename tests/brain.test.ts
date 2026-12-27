import { describe, expect, it } from 'vitest'
import { BANK } from '../bank'
import { Brain, DAY, GUESS, SLIP } from '../src/brain/brain'
import type { Answer } from '../src/brain/brain'
import { Coach, MOVES } from '../src/brain/coach'
import { buildCourse } from '../src/brain/course'
import { passOdds, quickPass, scoreOdds } from '../src/brain/exam'
import { addHabit } from '../src/brain/habits'
import { KNOWN, blend, firstMemory, recall, reviewMemory } from '../src/brain/memory'
import type { Grade } from '../src/brain/memory'
import { MIND_VERSION, addPoint, loadMind, newMind, saveMind } from '../src/brain/mind'
import type { Mind } from '../src/brain/mind'
import { Tracer, Values } from '../src/brain/net'
import { normal, seeded, sigmoid } from '../src/brain/rand'
import { Learner, OTHER_WORLD, WORLD } from '../src/brain/sim'

const course = buildCourse(BANK), N = course.units.length
const T0 = Date.UTC(2027, 0, 4, 16), TEST = T0 + 5 * DAY
const answer = (i: number, at: number, ok: boolean, more: Partial<Answer> = {}): Answer => ({ at, about: course.units[i].id, q: 'q', kind: 'mc', chars: 100, ok, hour: 9, ...more })
/** A stretch of practice: some answers right after each other, now and then a pause of some hours. */
const practice = (n: number, seed: number, from = T0) => {
  const r = seeded(seed)
  let at = from
  return Array.from({ length: n }, () => { at += r() < 0.03 ? 5 * 3600_000 : 15_000 + 20_000 * r(); return answer(Math.floor(r() * N), at, r() < 0.7, { ms: 5000 + 6000 * r(), dwell: 1000 + 5000 * r(), switches: r() < 0.1 ? 1 : 0, taught: r() < 0.1, move: Math.floor(r() * MOVES.length) }) })
}
const close = (a: ArrayLike<number>, b: ArrayLike<number>) => { let m = 0; for (let i = 0; i < Math.max(a.length, b.length); i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m }

describe('the networks learn in the right direction', () => {
  it('has the slopes of the sequence network right', () => {
    const r = seeded(3), net = new Tracer(5, 4, 5, 3, r), n = 7
    const vec = (k: number) => Float32Array.from({ length: k }, () => (r() < 0.3 ? 0 : normal(r)))
    const xs = Array.from({ length: n }, () => vec(5)), qs = Array.from({ length: n }, () => vec(4)), h0 = vec(5)
    /* -1 is read but not learned from. */
    const ys = [1, 0, 1, -1, 0, 1, 1]
    net.learn(h0, xs, qs, ys)
    const slope = net.p.g.slice()
    const loss = () => { let h: Float32Array = h0, s = 0; for (let t = 0; t < n; t++) { const p = sigmoid(net.judge(h, qs[t])); if (ys[t] >= 0) s -= Math.log(ys[t] ? p : 1 - p); h = net.read(h, xs[t]) } return s / n }
    let worst = 0
    for (let i = 0; i < net.p.w.length; i++) { const w = net.p.w[i], e = 2e-3; net.p.w[i] = w + e; const up = loss(); net.p.w[i] = w - e; const down = loss(); net.p.w[i] = w; worst = Math.max(worst, Math.abs((up - down) / (2 * e) - slope[i])) }
    expect(worst).toBeLessThan(2e-5)
  })
  it('has the slopes of the value network right, for small and for large errors', () => {
    const r = seeded(5), net = new Values([6, 9, 7, 4], r), x = Float32Array.from({ length: 6 }, () => normal(r))
    for (const target of [0.3, 9]) {
      net.p.g.fill(0); net.learn(x, 2, target, 1)
      const slope = net.p.g.slice(), loss = () => { const e = Math.abs(net.run(x)[3][2] - target); return e <= 1 ? 0.5 * e * e : e - 0.5 }
      let worst = 0
      for (let i = 0; i < net.p.w.length; i++) { const w = net.p.w[i], e = 1e-3; net.p.w[i] = w + e; const up = loss(); net.p.w[i] = w - e; const down = loss(); net.p.w[i] = w; worst = Math.max(worst, Math.abs((up - down) / (2 * e) - slope[i])) }
      expect(worst).toBeLessThan(2e-5)
    }
  })
  it('does not drift upward when it learns live from right and wrong answers', () => {
    /* A limit on the size of slopes once cut misses more than right answers. */
    const b = new Brain(course), r = seeded(8)
    let said = 0, right = 0
    for (let k = 0; k < 400; k++) { const s = b.observe(answer(k % N, T0 + k * 30_000, r() < 0.62), TEST)!; if (k >= 150) { said += s.said.regression / 250; right += s.ok ? 1 / 250 : 0 } }
    expect(Math.abs(said - right)).toBeLessThan(0.06)
  }, 20_000)
})

describe('memory', () => {
  /* Worked out separately in Python from the published formulas: long-term and short-term stability, difficulty, and recall after an hour, a day and five days. */
  const PUBLISHED: [path: [Grade, number][], m: number[], r: number[]][] = [
    [[[3, 0]], [3.9221, 3.13768, 3.530724], [0.96221, 0.937209, 0.898392]],
    [[[1, 0], [3, 1 / 144]], [0.53625, 19.937474, 6.109214], [0.905114, 0.778891, 0.687695]],
    [[[1, 0], [3, 1 / 144], [3, 1]], [2.051088, 125.089031, 6.050422], [0.975134, 0.904252, 0.828903]],
    [[[3, 0], [1, 2], [4, 0.5]], [2.668336, 24.325403, 8.320369], [0.946961, 0.871614, 0.7942]],
    [[[4, 0], [2, 3]], [16.574104, 166.392943, 4.636193], [0.994259, 0.978935, 0.959903]],
    [[[2, 0], [3, 1], [3, 3], [1, 6]], [2.601467, 0.853853, 9.189229], [0.896037, 0.82821, 0.752828]],
  ]
  it('matches the published FSRS-7 formulas', () => {
    for (const [path, m, r] of PUBLISHED) {
      let mem = firstMemory(path[0][0])
      for (const [g, days] of path.slice(1)) mem = reviewMemory(mem, days, g)
      expect(close([mem.long, mem.short, mem.d], m) / Math.max(...m)).toBeLessThan(1e-5)
      expect(close([1 / 24, 1, 5].map((d) => recall(mem, d)), r)).toBeLessThan(1e-5)
    }
  })
  it('merges two possible memories without changing the chance on test day', () => {
    for (const share of [0.1, 0.4, 0.8]) for (const days of [0.5, 3, 7]) for (const power of [0.4, 1, 3]) {
      const holds = (m: typeof KNOWN, d: number) => recall(m, d) ** power, weak = firstMemory(1)
      expect(Math.abs(holds(blend(KNOWN, weak, share, days, holds), days) - (share * holds(KNOWN, days) + (1 - share) * holds(weak, days)))).toBeLessThan(0.004)
    }
  })
})

describe('what an answer says', () => {
  it("follows Bayes' rule", () => {
    const right = new Brain(course, undefined, true).observe(answer(0, T0, true), TEST)!, wrong = new Brain(course, undefined, true).observe(answer(0, T0, false), TEST)!
    const p = right.before, bayes = (a: number, b: number) => (p * a) / (p * a + (1 - p) * b)
    expect(right.given).toBeCloseTo(bayes(1 - SLIP.mc, GUESS.mc), 6)
    expect(wrong.given).toBeCloseTo(bayes(SLIP.mc, 1 - GUESS.mc), 6)
    /* The explanation adds what sticks. */
    const stick = new Brain(course, undefined, true).stick()
    expect(wrong.after).toBeCloseTo(wrong.given + (1 - wrong.given) * stick, 6)
  })
  it('gives the same result when a guess or the reading time is added later', () => {
    const early = practice(60, 4), at = early[59].at + 20_000, last = answer(7, at, true, { ms: 7000 }), more = { guessed: true, dwell: 900 }
    const known = new Brain(course), later = new Brain(course)
    for (const a of early) { known.observe(a, TEST); later.observe(a, TEST) }
    const one = known.observe({ ...last, ...more }, TEST, { learn: false })!
    later.observe(last, TEST, { learn: false })
    const two = later.amend(more, TEST)!
    expect(two).toEqual({ before: one.before, given: one.given, after: one.after, gain: one.gain, z: one.z })
    known.train(); later.train()
    expect(later.traces).toEqual(known.traces)
    expect([later.ability, later.keep, later.learn, later.care, later.pace, later.topics]).toEqual([known.ability, known.keep, known.learn, known.care, known.pace, known.topics])
    expect(close(later.network.p.w, known.network.p.w)).toBe(0)
    expect(later.traces[7]!.read).toBe(900)
  })
  it('takes a silent answer as evidence that teaches nothing', () => {
    const quiet = new Brain(course, undefined, true).observe(answer(0, T0, false, { silent: true }), TEST)!, loud = new Brain(course, undefined, true).observe(answer(0, T0, false), TEST)!
    expect(quiet.given).toBeCloseTo(loud.given, 9)
    expect(quiet.after).toBeCloseTo(quiet.given, 6)
    expect(quiet.gain).toBeLessThan(0.002); expect(loud.gain).toBeGreaterThan(quiet.gain + 0.01)
  })
  it('keeps the reading time of the last explanation', () => {
    const b = new Brain(course, undefined, true)
    b.observe(answer(3, T0, false), TEST); expect(b.traces[3]!.read).toBeUndefined()
    b.amend({ dwell: 4200 }, TEST); expect(b.traces[3]!.read).toBe(4200)
    b.observe(answer(4, T0 + 30_000, true, { dwell: 1500 }), TEST); expect(b.traces[4]!.read).toBe(1500)
  })
  it('can train later, with the same result', () => {
    const now = new Brain(course), later = new Brain(course)
    practice(50, 9).forEach((a, k) => { now.observe(a, TEST); later.observe(a, TEST, { learn: false }); if (k % 3 !== 1) later.train() })
    expect(later.pending).toBeDefined()
    later.train(); later.train()
    expect(later.pending).toBeUndefined()
    expect(close(now.network.p.w, later.network.p.w)).toBe(0); expect(close(now.regression.w, later.regression.w)).toBe(0); expect(close(now.h, later.h)).toBe(0)
  })
})

describe('being asked never makes test day worse', () => {
  it('holds for made-up learners', () => {
    for (const world of [WORLD, OTHER_WORLD]) for (let s = 0; s < 12; s++) {
      const l = new Learner(course, seeded(s), world), r = seeded(s + 500)
      let at = T0
      l.sit(at)
      for (let k = 0; k < 100; k++) {
        at += r() < 0.05 ? (0.2 + r()) * DAY : 20_000 + 40_000 * r()
        const test = at + (0.2 + 5 * r()) * DAY, i = Math.floor(r() * N), before = l.worth(i, test), known = l.known[i], got = l.answer(i, 'mc', 100, at, false)
        if (known && got.ok) expect(l.worth(i, test)).toBeGreaterThanOrEqual(before - 1e-9)
      }
    }
  })
  it('holds for what the model believes and for the forecast', () => {
    let lowest = 0, lowestScore = 0, lowestGain = 0
    for (let s = 0; s < 8; s++) {
      const b = new Brain(course, undefined, true), r = seeded(s + 900)
      let at = T0
      b.ability.mean = 1.2 * normal(r); b.keep.mean = 0.6 * normal(r)
      const end = T0 + (1 + 9 * r()) * DAY
      for (let k = 0; k < 120; k++) {
        at += r() < 0.05 ? (0.1 + 0.3 * r()) * DAY : 15_000 + 30_000 * r()
        const test = Math.max(end, at + 0.1 * DAY), i = Math.floor(r() * 100), ok = r() < 0.75, before = b.know(i, test), look = k > 0 && k % 9 === 0, was = look ? b.exam(test, 29).score : 0
        const step = b.observe(answer(i, at, ok, { ms: 7600 * Math.exp(0.35 * normal(r)) }), test)!
        if (!ok || !k) continue
        lowest = Math.min(lowest, b.know(i, test) - before); lowestGain = Math.min(lowestGain, step.gain)
        if (look) lowestScore = Math.min(lowestScore, b.exam(test, 29).score - was)
      }
    }
    expect(lowest).toBeGreaterThan(-1e-5); expect(lowestScore).toBeGreaterThan(-1e-5); expect(lowestGain).toBe(0)
  })
})

describe('forecasts', () => {
  it('counts every score exactly', () => {
    const p = [0.9, 0.5, 0.2], odds = scoreOdds(p)
    expect(close(odds, [0.1 * 0.5 * 0.8, 0.9 * 0.5 * 0.8 + 0.1 * 0.5 * 0.8 + 0.1 * 0.5 * 0.2, 0.9 * 0.5 * 0.8 + 0.9 * 0.5 * 0.2 + 0.1 * 0.5 * 0.2, 0.9 * 0.5 * 0.2])).toBeLessThan(1e-12)
    expect(passOdds(p, 2)).toBeCloseTo(odds[2] + odds[3], 12)
  })
  it('has a quick way that is close to the exact one', () => {
    const r = seeded(6)
    for (let k = 0; k < 300; k++) { const c = r(), ps = Array.from({ length: 36 }, () => Math.min(0.97, c + (1 - c) * r())); expect(Math.abs(quickPass(ps.reduce((a, b) => a + b, 0), ps.reduce((a, b) => a + b * (1 - b), 0), 29) - passOdds(ps, 29))).toBeLessThan(0.02) }
  })
  it('agrees with playing the exam many times', () => {
    const b = new Brain(course, undefined, true)
    for (const a of practice(250, 12)) b.observe(a, TEST)
    const f = b.exam(TEST, 29), r = seeded(77), rows = course.tests, span = (care: number) => 1 - GUESS.mc - Math.min(0.3, Math.max(0.02, SLIP.mc * Math.exp(care) - 0.03)), rounds = 6000
    let pass = 0, score = 0
    for (let k = 0; k < rounds; k++) {
      const person = normal(r) * Math.sqrt(b.ability.v), keep = normal(r) * Math.sqrt(b.keep.v), learn = normal(r) * Math.sqrt(b.learn.v), s = span(b.care.mean - b.care.v / 2 + normal(r) * Math.sqrt(b.care.v)), topics = b.topics.map((t) => person + normal(r) * Math.sqrt(t.v))
      const test = rows[k % rows.length]
      let right = 0
      for (const i of test) {
        const u = course.units[i], t = b.traces[i], z = b.ability.mean + b.topics[u.topic].mean - (u.number ? 0.7 : 0)
        const m = t ? t.m : KNOWN, days = (TEST - (t ? t.at : b.born)) / DAY, stays = recall(m, days) ** Math.exp(-(b.keep.mean + keep))
        if (r() < GUESS.mc + s * (t ? Math.min(1, Math.max(0, t.k + learn * t.by)) : sigmoid(z + topics[u.topic])) * stays) right++
      }
      pass += right >= 29 ? 1 / rounds : 0; score += right / rounds
    }
    expect(Math.abs(f.score - score)).toBeLessThan(0.25); expect(Math.abs(f.pass - pass)).toBeLessThan(0.03)
    expect(f.low).toBeLessThanOrEqual(f.pass); expect(f.high).toBeGreaterThanOrEqual(f.pass); expect(f.scoreLow).toBeLessThan(f.scoreHigh)
    expect(f.tests).toHaveLength(20)
  })
})

describe('saving a mind', () => {
  const bank = { topics: BANK.topics, facts: BANK.facts }
  const drive = (m: Mind, answers: Answer[], from = 0) => answers.forEach((a, k) => {
    const d = m.coach.decide(a.at - 9000, TEST, 0)!, step = m.brain.observe({ ...a, move: d.move }, TEST, { learn: false })!
    addHabit(m.habits, a, step, m.brain.sitting.n); m.coach.reward(d, step.gain, 12); m.brain.train(); if (k % 10 === 0) addPoint(m, { at: a.at, n: from + k, ...m.brain.exam(TEST, 29) })
  })
  const mind = newMind(bank), all = practice(380, 21).map((a, k) => ({ ...a, about: course.units[k % N].id }))
  drive(mind, all.slice(0, 360))
  const text = JSON.stringify(saveMind(mind)), again = () => loadMind(bank, JSON.parse(text))!

  it('is small enough, also when every fact was asked', () => { expect(mind.brain.traces.every(Boolean)).toBe(true); expect(text.length).toBeLessThan(180_000) })
  it('goes on exactly like one that was never saved', () => {
    const loaded = again()
    expect(JSON.stringify(saveMind(loaded))).toBe(text)
    for (const a of all.slice(360)) { mind.brain.observe(a, TEST); loaded.brain.observe(a, TEST) }
    expect(loaded.brain.traces).toEqual(mind.brain.traces); expect(loaded.brain.exam(TEST, 29)).toEqual(mind.brain.exam(TEST, 29)); expect(loaded.brain.recent).toEqual(mind.brain.recent)
    /* Older replay is left out, so the network may differ a little. */
    expect(close(loaded.brain.network.p.w, mind.brain.network.p.w)).toBeLessThan(0.02)
  })
  it('refuses what is damaged or from another version', () => {
    const s = JSON.parse(text)
    expect(s.v).toBe(MIND_VERSION)
    const brain = (x: object) => ({ ...s, brain: { ...s.brain, ...x } }), coach = (x: object) => ({ ...s, coach: { ...s.coach, ...x } }), row = s.brain.traces[0]
    const damaged = [
      null, undefined, 5, 'x', {}, [], { ...s, v: 'older' }, { ...s, brain: undefined }, { ...s, coach: undefined }, { ...s, n: 'many' }, { ...s, born: null }, { ...s, habits: {} }, { ...s, line: [[1, 2]] },
      brain({ network: s.brain.network.slice(8) }), brain({ regression: '?' }), brain({ h: '' }), brain({ past: '' }), brain({ people: [[0, 1]] }), brain({ people: s.brain.people.map(() => [0, -1]) }), brain({ share: [1] }),
      brain({ traces: [[row[0]]] }), brain({ traces: [[row[0], -1, ...row.slice(2)]] }), brain({ traces: [[...row.slice(0, 4), null, ...row.slice(5)]] }), coach({ values: '' }), coach({ effects: [] }), coach({ turns: '' }),
    ]
    damaged.forEach((bad, k) => expect(loadMind(bank, bad), `case ${k}`).toBeNull())
    /* An answer about something the bank no longer has is skipped. */
    expect(loadMind(bank, brain({ traces: [['gone', ...row.slice(1)]] }))!.brain.traces.some(Boolean)).toBe(false)
  })
  it('keeps what is known when questions are reworded or facts come and go', () => {
    const loaded = again(), gone = new Set(bank.facts.slice(0, 5).map((f) => f.id))
    const other = { topics: bank.topics, facts: [...bank.facts.filter((f) => !gone.has(f.id)).map((f) => ({ ...f, say: `${f.say} (reworded)` })), { ...bank.facts[0], id: 'brand-new-1' }] }
    const m = loadMind(other, JSON.parse(text))!
    expect(m).not.toBeNull()
    expect(m.brain.traces[m.course.index.get('brand-new-1')!]).toBeUndefined()
    let same = 0
    loaded.course.units.forEach((u, i) => { const j = m.course.index.get(u.id); if (j !== undefined && u.id !== 'brand-new-1') { expect(m.brain.traces[j]).toEqual(loaded.brain.traces[i]); same++ } })
    expect(same).toBe(N - 5)
    expect(m.coach.decide(TEST - DAY, TEST)).not.toBeNull()
  })
  it('gives the same mind for the same answers', () => {
    const build = () => { const b = new Brain(course), c = new Coach(b, undefined, seeded(5)), moves: number[] = []; for (const a of practice(40, 31)) { moves.push(c.decide(a.at - 5000, TEST)!.unit); b.observe(a, TEST) } return { moves, w: b.network.p.w, f: b.exam(TEST, 29) } }
    const a = build(), b = build()
    expect(b.moves).toEqual(a.moves); expect(b.f).toEqual(a.f); expect(close(a.w, b.w)).toBe(0)
  })
})

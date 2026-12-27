import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BANK } from '../bank/index.ts'
import { ApiError, drainSync, dropQueueCache, readQueue, write } from '../src/lib/account'
import { indexBank } from '../src/lib/bank'
import { QUESTION } from '../src/data'
import { freshState } from '../src/lib/engine'
import type { State } from '../src/lib/engine'
import { Core, eraOf, factMark, testTime, testWhen } from '../src/lib/instructor'
import type { Answered, Pick, World } from '../src/lib/instructor'
import { mergeStates } from '../src/lib/merge'
import type { How, Signal } from '../src/lib/signals'

const bank = indexBank(BANK)
const DAY = 86_400_000
const MONDAY = Date.UTC(2026, 11, 21, 18)
const how = (x: Partial<How> = {}): How => ({ first: 1200, switches: 0, looks: 2, away: 0, idle: 900, scrolls: 0, input: 'touch', trace: [[1200, 'press 0']], ...x })

/** Stands in for the server, following the same rules as server/app.ts. */
class Server {
  rows = new Map<string, Signal>()
  model: { epoch: number; version: string; answers: number; seen: Record<string, number>; data: unknown } | null = null
  old: { at: string; q: string; rule: string; ok: boolean; ms: number; where: string }[] = []
  online = true
  since: string | null = null
  posts = 0
  /** Says no to a copy of the model, as the server does when it is too large. */
  picky = false
  page = 300
  send = (async (path: string, body?: unknown) => {
    if (!this.online) throw new ApiError(0, 'offline')
    await new Promise((r) => setTimeout(r, 5))
    if (path.startsWith('learn?')) {
      const asks = new URLSearchParams(path.slice(6)), epoch = Number(asks.get('epoch')), known = this.model?.epoch === epoch && this.model.version === asks.get('version') ? this.model.seen : {}
      const rest = [...this.rows.values()].filter((r) => r.epoch === epoch && r.seq > (known[r.visit] ?? 0)).sort((x, y) => x.at.localeCompare(y.at) || x.seq - y.seq)
      return { delta: structuredClone(rest.slice(0, this.page)), more: rest.length > this.page, since: this.since, recent: structuredClone([...this.rows.values()].filter((r) => r.epoch === epoch).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 60)), model: this.model?.epoch === epoch ? structuredClone(this.model) : null, old: this.rows.size ? this.old.filter((o) => o.at < [...this.rows.values()][0].at) : this.old }
    }
    if (path === 'forget') { this.rows.clear(); this.model = null; this.old = []; this.since = new Date(clock.t).toISOString(); return { ok: true, since: this.since } }
    this.posts++
    const b = structuredClone(body) as { epoch: number; since: string | null; signals: Signal[]; seen: Record<string, number> | null; model?: { version: string; answers: number; seen: Record<string, number>; data: unknown } }
    if (b.model && this.picky) throw new ApiError(413, 'too large')
    if (b.since !== this.since) return { signals: [], more: false, since: this.since }
    for (const s of b.signals) { const k = `${s.visit}.${s.seq}`; if ((s.edit ?? 0) >= (this.rows.get(k)?.edit ?? 0)) this.rows.set(k, s) }
    if (b.model && (!this.model || b.epoch > this.model.epoch || (b.epoch === this.model.epoch && b.model.answers >= this.model.answers))) this.model = { epoch: b.epoch, ...b.model }
    const { seen } = b
    if (!seen) return { signals: [], more: false, since: this.since }
    const all = [...this.rows.values()].filter((s) => s.epoch === b.epoch && s.seq > (seen[s.visit] ?? 0)).sort((x, y) => x.at.localeCompare(y.at) || x.seq - y.seq)
    return { signals: all.slice(0, this.page), more: all.length > this.page, since: this.since }
  }) as World['send']
}

const clock = { t: MONDAY }
class Phone {
  store = new Map<string, string>()
  core!: Core
  tabs: Core[] = []
  constructor(readonly server: Server) {}
  /** Opens the app, in another tab when it is open already. `core` is the latest one. */
  open(state: State = freshState(), load: World['load'] = () => import('../src/lib/brainware')) {
    const core: Core = this.core = new Core('u1', () => {}, {
      send: this.server.send, get: (k) => this.store.get(k) ?? null, names: (start) => [...this.store.keys()].filter((k) => k.startsWith(start)),
      set: (k, v) => {
        if (v === null) this.store.delete(k); else this.store.set(k, v)
        if (v && k.startsWith('trip:u1:signals:')) for (const t of this.tabs) if (t !== core) setTimeout(() => t.adopt())
      },
      now: () => clock.t, idle: (f) => { setTimeout(f, 1) }, screen: () => 'phone', load,
    })
    core.setContext(eraOf(state), MONDAY + 5 * DAY, state.signals === 'off')
    this.tabs.push(core)
    return this
  }
  /** The page is gone, the way a browser closes it: hidden first, and nothing after that. */
  close(core = this.core) { core.hide(); core.keep(); void core.flush('leaving'); core.end(true); this.tabs = this.tabs.filter((t) => t !== core); return this }
  unsent() { return [...this.store].filter(([k]) => k.startsWith('trip:u1:signals:')).flatMap(([, v]) => JSON.parse(v) as Signal[]) }
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const run = async <T,>(p: Promise<T>): Promise<T> => { let over = false; void p.finally(() => { over = true }).catch(() => {}); while (!over) await wait(10); return p }
/** One question from start to finish: answered, explanation read, moved on. */
const drive = (p: Phone, ok = true, state = freshState(), read = 3000): Pick => {
  const pick = p.core.next(state)!
  clock.t += 4000
  p.core.answered({ q: pick.q, ok, given: 'x', ms: 4000, where: 'drive', how: how(), pick })
  clock.t += read
  p.core.moveOn()
  return pick
}
const answers = (p: Phone) => p.core.mind!.brain.n
/** A question somewhere in the app, outside of a drive. */
const ask = (core: Core, id = 'stop.1', x: Partial<Answered> = {}) => { clock.t += 5000; return core.answered({ q: bank.question.get(id)!.q, ok: true, given: '', ms: 3000, where: 'topics', how: how(), ...x }) }

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); clock.t = MONDAY })
afterEach(() => { vi.useRealTimers() })

describe('the instructor hears every answer', () => {
  it('learns from answers given before it existed, once', async () => {
    const server = new Server()
    server.old = Array.from({ length: 30 }, (_, i) => ({ at: new Date(MONDAY - DAY + i * 60_000).toISOString(), q: 'p-beams-1', rule: 'p-beams', ok: i % 3 > 0, ms: 5000, where: 'study' }))
    const phone = new Phone(server).open()
    await run(phone.core.start(bank))
    expect(answers(phone)).toBe(30)
    expect(phone.core.forecast!.pass).toBeGreaterThan(0)
    await wait(3000)
    expect(server.model!.answers).toBe(30)
    const other = new Phone(server).open()
    await run(other.core.start(bank))
    expect(answers(other)).toBe(30)
  })

  it('says what it expected, stores the row, and adds the reading time later', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    const pick = phone.core.next(freshState())!
    expect(bank.question.has(pick.q.id) || pick.q.concept.includes('-')).toBe(true)
    clock.t += 6000
    const step = phone.core.answered({ q: pick.q, ok: true, given: 'yes', ms: 6000, where: 'drive', how: how({ switches: 1 }), pick })!
    expect(step.after).toBeGreaterThan(step.before)
    await wait(2000)
    const sent = [...server.rows.values()][0]
    expect(sent).toMatchObject({ seq: 1, q: pick.q.id, ok: true, ms: 6000, switches: 1, move: pick.move, where: 'drive', screen: 'phone', guessed: false })
    expect(sent.p).toBeGreaterThan(0)
    expect(sent.values).toHaveLength(pick.d.values.length)
    expect(sent.dwell).toBeUndefined()
    clock.t += 7000
    phone.core.moveOn()
    await wait(2000)
    expect(server.rows.size).toBe(1)
    expect([...server.rows.values()][0]).toMatchObject({ dwell: 7000 })
    expect([...server.rows.values()][0].reward).toBeTypeOf('number')
    expect(phone.unsent()).toEqual([])
  })

  it('credits a strategy when what it asked is still remembered, live and when the mind is made again', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    for (let day = 0; day < 3; day++) {
      clock.t = MONDAY + day * DAY
      for (let i = 0; i < 30; i++) drive(phone, i % 4 > 0)
      await wait(3000)
    }
    const credit = (p: Phone) => { const { brain, coach } = p.core.mind!; return { asked: brain.traces.filter((t) => t && t.move >= 0).length, seen: coach.effects.map((e) => e.n) } }
    const live = credit(phone)
    expect(live.asked).toBeGreaterThan(20)
    expect(live.seen.reduce((n, x) => n + x, 0)).toBeGreaterThan(5)
    /* An answer right after the rule card proves nothing about it. */
    const { traces } = phone.core.mind!.brain, asked = BANK.facts.find((f) => { const t = traces[phone.core.mind!.brain.unitsOf(f.id)[0]]; return t && t.move >= 0 })!
    clock.t += 3_600_000
    phone.core.answered({ q: bank.question.get(asked.questions[0].id)!.q, ok: true, given: '', ms: 3000, where: 'coaching', how: how() })
    expect(credit(phone).seen).toEqual(live.seen); phone.core.moveOn(); await wait(3000); live.asked = credit(phone).asked
    server.model = null
    const other = new Phone(server).open()
    await run(other.core.start(bank)); await wait(3000)
    expect(credit(other)).toEqual(live)
  })

  it('believes someone who says it was a guess', async () => {
    const phone = new Phone(new Server()).open()
    await run(phone.core.start(bank))
    const pick = phone.core.next(freshState())!
    const known = phone.core.answered({ q: pick.q, ok: true, given: '', ms: 3000, where: 'drive', how: how(), pick })!.given
    expect(phone.core.guessed()!.given).toBeLessThan(known)
    expect(phone.core.recent[0].guessed).toBe(true)
    expect(answers(phone)).toBe(1)
  })

  it('does not count reading time in a test, where no explanation is shown', async () => {
    const phone = new Phone(new Server()).open()
    await run(phone.core.start(bank))
    const { q } = bank.question.get('stop.1')!
    const step = phone.core.answered({ q, ok: false, given: '', ms: 3000, where: 'test', how: how() })!
    expect(step.after).toBeCloseTo(step.given, 6)
    clock.t += 9000
    phone.core.moveOn()
    expect(phone.core.recent[0].dwell).toBeUndefined()
  })

  it('hears which rules were read again on a revision card, unless measuring is paused', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    for (const id of ['a-bac', 'a-open']) { phone.core.read(id); clock.t += 60_000; phone.core.answered({ q: QUESTION.get(`${id}-1`)!, ok: true, given: '', ms: 3000, where: 'study', how: how() }) }
    const { brain } = phone.core.mind!, i = brain.unitsOf('a-open')[0]
    clock.t += 2 * DAY
    const before = brain.know(i, phone.core.test)
    for (const id of ['a-bac', 'a-open']) phone.core.read(id)
    clock.t += 9000
    phone.core.answered({ q: QUESTION.get('a-bac-2')!, ok: true, given: '', ms: 3000, where: 'review', how: how(), card: ['a-open'] })
    expect(brain.know(i, phone.core.test)).toBeGreaterThan(before)
    expect(phone.core.recent[0]).toMatchObject({ where: 'review', taught: true, shown: 6, card: ['a-open'] })
    await wait(2000)
    expect([...server.rows.values()].at(-1)).toMatchObject({ card: ['a-open'] })
    phone.core.setContext(0, phone.core.test, true)
    phone.core.answered({ q: QUESTION.get('a-bac-3')!, ok: true, given: '', ms: 0, where: 'review', how: how(), card: ['a-open'] })
    expect(phone.core.recent[0].card).toBeUndefined()
  })

  it('knows when the rule was shown shortly before, in the plan too', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    phone.core.read('p-beams')
    clock.t += 90_000
    const q = QUESTION.get('p-beams-1')!
    const step = phone.core.answered({ q, ok: true, given: '', ms: 5000, where: 'study', how: how() })!
    expect(phone.core.recent[0]).toMatchObject({ taught: true, shown: 85 })
    /* The same answer without the card says more about what was known before. */
    const other = new Phone(new Server()).open()
    await run(other.core.start(bank))
    expect(other.core.answered({ q, ok: true, given: '', ms: 5000, where: 'topics', how: how() })!.p).toBeLessThan(step.p)
    expect(other.core.recent[0]).toMatchObject({ taught: false })
    expect(other.core.recent[0].shown).toBeUndefined()
    /* After a reload the card is not forgotten. A day later it no longer counts. */
    await wait(1000)
    phone.close().open()
    await run(phone.core.start(bank))
    phone.core.answered({ q, ok: true, given: '', ms: 5000, where: 'topics', how: how() })
    expect(phone.core.recent[0]).toMatchObject({ taught: true, shown: 85 })
    clock.t += DAY
    phone.core.answered({ q, ok: true, given: '', ms: 5000, where: 'topics', how: how() })
    expect(phone.core.recent[0].taught).toBe(false)
    phone.core.answered({ q, ok: true, given: '', ms: 5000, where: 'coaching', how: how() })
    expect(phone.core.recent[0]).toMatchObject({ taught: true, shown: 0 })
  })

  it('keeps only right and wrong when measuring is paused', async () => {
    const server = new Server(), phone = new Phone(server).open({ ...freshState(), signals: 'off' })
    await run(phone.core.start(bank))
    drive(phone)
    await wait(3000)
    const row = [...server.rows.values()][0]
    for (const k of ['ms', 'first', 'switches', 'looks', 'away', 'idle', 'scrolls', 'input', 'dwell', 'replays', 'handbook', 'screen', 'trace'] as const) expect(row[k], k).toBeUndefined()
    expect(row.ok).toBe(true)
    expect(answers(phone)).toBe(1)
  })
})

describe('nothing is lost or counted twice', () => {
  it('goes on after a reload', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    for (let i = 0; i < 12; i++) drive(phone, i % 4 > 0)
    await wait(4000)
    const before = phone.core.forecast!.pass
    phone.close().open()
    await run(phone.core.start(bank))
    expect(answers(phone)).toBe(12)
    expect(phone.core.forecast!.pass).toBeCloseTo(before, 2)
    await wait(3000)
    expect(answers(phone)).toBe(12)
    expect(server.rows.size).toBe(12)
  })

  it('brings two devices together', async () => {
    const server = new Server(), phone = new Phone(server).open(), laptop = new Phone(server).open()
    await run(phone.core.start(bank)); await run(laptop.core.start(bank))
    for (let i = 0; i < 7; i++) drive(phone)
    for (let i = 0; i < 5; i++) drive(laptop, false)
    await wait(4000)
    phone.core.pull(0); laptop.core.pull(0)
    await wait(4000)
    expect(answers(phone)).toBe(12); expect(answers(laptop)).toBe(12)
    phone.core.pull(0); laptop.core.pull(0)
    await wait(4000)
    expect(answers(phone)).toBe(12); expect(answers(laptop)).toBe(12)
    const latest = (p: Phone) => p.core.recent.map((r) => `${r.visit} ${r.seq}`)
    expect(latest(phone)).toHaveLength(12)
    expect(latest(phone)).toEqual(latest(laptop))
    /* A third one starts from the saved copy and the answers after it. */
    for (let i = 0; i < 6; i++) drive(phone)
    await wait(4000)
    const tablet = new Phone(server).open()
    await run(tablet.core.start(bank)); await wait(4000)
    expect(answers(tablet)).toBe(18)
    expect(latest(tablet)).toEqual(latest(phone))
    /* The progress line ends at the last answer, wherever it was given. */
    for (const p of [laptop, tablet]) { p.core.pull(0); await wait(4000); const end = p.core.mind!.line.at(-1)!; expect(end.n).toBe(18); expect(end.pass).toBeCloseTo(p.core.forecast!.pass, 3) }
  })

  it('waits with news from another device while an answer is still open', async () => {
    const server = new Server(), phone = new Phone(server).open(), laptop = new Phone(server).open()
    await run(phone.core.start(bank)); await run(laptop.core.start(bank))
    for (let i = 0; i < 3; i++) drive(laptop)
    await wait(3000)
    const pick = phone.core.next(freshState())!
    phone.core.answered({ q: pick.q, ok: true, given: '', ms: 3000, where: 'drive', how: how(), pick })
    phone.core.pull(0)
    await wait(2500)
    expect(answers(phone)).toBe(1)
    clock.t += 5000
    phone.core.moveOn()
    await wait(200)
    expect(answers(phone)).toBe(4)
    expect(phone.core.recent[0].dwell).toBe(5000)
  })

  it('works offline and catches up afterwards', async () => {
    const server = new Server()
    server.old = Array.from({ length: 10 }, (_, i) => ({ at: new Date(MONDAY - DAY + i * 60_000).toISOString(), q: 'p-beams-1', rule: 'p-beams', ok: true, ms: 5000, where: 'study' }))
    server.online = false
    const phone = new Phone(server).open()
    await run(phone.core.start(bank))
    for (let i = 0; i < 70; i++) drive(phone, i % 5 > 0)
    expect(answers(phone)).toBe(70)
    await wait(3000)
    server.online = true
    phone.core.pull(0)
    await wait(8000)
    expect(server.rows.size).toBe(70)
    expect(answers(phone)).toBe(80)
    expect(phone.unsent()).toEqual([])
  })

  it('counts answers from before it was loaded, also those already sent', async () => {
    const server = new Server(), phone = new Phone(server)
    phone.open(freshState(), () => Promise.reject(new Error('no connection')))
    await run(phone.core.start(bank))
    expect(phone.core.error).toBeTruthy()
    for (const id of ['stop.1', 'yield.1', 'hill.1']) { clock.t += 9000; phone.core.answered({ q: bank.question.get(id)!.q, ok: true, given: '', ms: 3000, where: 'topics', how: how() }); phone.core.moveOn() }
    await wait(3000)
    expect(server.rows.size).toBe(3)
    phone.open()
    clock.t += 9000
    phone.core.answered({ q: bank.question.get('dip.1')!.q, ok: true, given: '', ms: 3000, where: 'topics', how: how() })
    phone.core.moveOn()
    await run(phone.core.start(bank))
    await wait(3000)
    expect(answers(phone)).toBe(4)
    expect(phone.core.mind!.brain.traces.filter(Boolean)).toHaveLength(4)
  })

  it('knows all answers of two tabs, with and without a connection', async () => {
    const server = new Server(), phone = new Phone(server).open()
    const one = phone.core
    await run(one.start(bank))
    const two = phone.open().core
    await run(two.start(bank))
    await wait(3000)
    server.online = false
    for (const id of ['stop.1', 'yield.1', 'hill.1', 'dip.1']) { ask(one, id); one.moveOn(); ask(two, id, { ok: false }); two.moveOn(); await wait(1000) }
    /* An explanation stays open in the first tab while the second one goes on. */
    ask(one, 'stop.2')
    ask(two, 'yield.1'); two.moveOn()
    await wait(2000)
    expect(two.mind!.brain.n).toBe(10)
    expect(one.mind!.brain.n).toBe(9)
    phone.close(one).close(two).open()
    await run(phone.core.start(bank))
    expect(answers(phone)).toBe(10)
    expect(phone.unsent()).toHaveLength(10)
    server.online = true
    clock.t += 60_000
    phone.core.pull(0)
    await wait(5000)
    expect(server.rows.size).toBe(10)
    expect(phone.unsent()).toEqual([])
    expect(answers(phone)).toBe(10)
  })

  it('has every answer that is given while it is still taking in others', async () => {
    const server = new Server(), phone = new Phone(server).open()
    server.online = false
    const loading = phone.core.start(bank)
    for (let i = 0; i < 60; i++) { ask(phone.core, i % 2 ? 'stop.1' : 'yield.1'); phone.core.moveOn(); if (i % 7 === 0) await wait(1) }
    await run(loading)
    ask(phone.core)
    expect(answers(phone)).toBe(61)
  })

  it('is done with a test question at once, so news from other devices never waits for it', async () => {
    const server = new Server(), phone = new Phone(server).open(), laptop = new Phone(server).open()
    await run(phone.core.start(bank)); await run(laptop.core.start(bank))
    ask(phone.core, 'stop.1', { where: 'exam' })
    for (let i = 0; i < 5; i++) drive(laptop)
    await wait(4000)
    phone.core.pull(0)
    await wait(1000)
    expect(answers(phone)).toBe(6)
  })

  it('says whether everything could be sent, so nobody loses answers by logging out', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    const other = phone.core
    ask(other); other.moveOn()
    phone.open()
    await run(phone.core.start(bank))
    server.online = false
    ask(phone.core, 'yield.1')
    expect(await run(phone.core.finish())).toBe(false)
    server.online = true
    expect(await run(phone.core.finish())).toBe(true)
    expect(server.rows.size).toBe(2)
  })

  it('neither sends nor keeps anything after someone has logged out', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    ask(phone.core); phone.core.moveOn()
    phone.core.end(false)
    const { posts } = server, size = phone.store.size
    ask(phone.core, 'yield.1'); phone.core.moveOn(); phone.core.pull(0); void phone.core.flush('leaving')
    await wait(60_000)
    expect(server.posts).toBe(posts)
    expect(phone.unsent()).toEqual([])
    expect(phone.store.size).toBe(size)
  })

  it('still stores the answers when the server refuses the model', async () => {
    const server = new Server(), phone = new Phone(server).open()
    server.picky = true
    await run(phone.core.start(bank))
    for (let i = 0; i < 25; i++) { drive(phone); if (i % 5 === 4) await wait(3000) }
    await wait(4000)
    expect(server.rows.size).toBe(25)
    expect(server.model).toBeNull()
    const laptop = new Phone(server).open()
    await run(laptop.core.start(bank)); await wait(3000)
    expect(answers(laptop)).toBe(25)
  })

  it('reads a long history page by page', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    for (let i = 0; i < 45; i++) drive(phone, i % 3 > 0)
    await wait(6000)
    server.model = null; server.page = 10
    const laptop = new Phone(server).open()
    await run(laptop.core.start(bank)); await wait(8000)
    expect(answers(laptop)).toBe(45)
  })
})

describe('starting over', () => {
  it('forgets everything from before, on every device', async () => {
    const server = new Server(), phone = new Phone(server).open(), laptop = new Phone(server).open()
    await run(phone.core.start(bank)); await run(laptop.core.start(bank))
    for (let i = 0; i < 11; i++) drive(phone)
    await wait(4000)
    const later: State = { ...freshState(), epoch: 1 }
    phone.core.setContext(eraOf(later), MONDAY + 5 * DAY, false)
    expect(answers(phone)).toBe(0)
    for (let i = 0; i < 2; i++) drive(phone)
    await wait(4000)
    expect(answers(phone)).toBe(2)
    laptop.core.setContext(eraOf(later), MONDAY + 5 * DAY, false)
    await wait(4000)
    expect(answers(laptop)).toBe(2)
    phone.open(later)
    await run(phone.core.start(bank)); await wait(3000)
    expect(answers(phone)).toBe(2)
  })

  it('erases the server and starts empty', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    for (let i = 0; i < 3; i++) drive(phone)
    await run(phone.core.forget())
    await wait(3000)
    expect(server.rows.size).toBe(0)
    expect(answers(phone)).toBe(0)
    expect(phone.core.recent).toEqual([])
    clock.t += 60_000
    drive(phone)
    await wait(3000)
    expect(server.rows.size).toBe(1)
    phone.open()
    await run(phone.core.start(bank)); await wait(2000)
    expect(answers(phone)).toBe(1)
  })

  it('does not let a device that was offline bring erased answers back', async () => {
    const server = new Server(), phone = new Phone(server).open(), laptop = new Phone(server).open()
    await run(phone.core.start(bank)); await run(laptop.core.start(bank))
    for (let i = 0; i < 12; i++) drive(laptop)
    await wait(4000)
    server.online = false
    for (let i = 0; i < 3; i++) drive(laptop)
    await wait(3000)
    server.online = true
    clock.t += 60_000
    await run(phone.core.forget())
    clock.t += 60_000
    server.online = false
    for (let i = 0; i < 2; i++) drive(laptop)
    server.online = true
    laptop.core.pull(0)
    await wait(5000)
    expect(answers(laptop)).toBe(2)
    expect(server.rows.size).toBe(2)
    expect(server.model).toBeNull()
    phone.core.pull(0)
    await wait(3000)
    expect(answers(phone)).toBe(2)
  })
})

describe('erasing while something else is going on', () => {
  it('does not bring back a saved mind when it hears of the erase before that is loaded', async () => {
    const server = new Server(), phone = new Phone(server).open(), laptop = new Phone(server).open()
    await run(phone.core.start(bank)); await run(laptop.core.start(bank))
    for (let i = 0; i < 12; i++) drive(laptop)
    await wait(4000)
    laptop.close()
    clock.t += 60_000
    await run(phone.core.forget())
    clock.t += 60_000
    /* Opened again, and a question is answered before the instructor is there. */
    laptop.open()
    ask(laptop.core); laptop.core.moveOn()
    void laptop.core.flush('leaving')
    await wait(500)
    await run(laptop.core.start(bank))
    expect(answers(laptop)).toBe(1)
    for (let i = 0; i < 10; i++) drive(laptop)
    await wait(8000)
    expect(server.rows.size).toBe(11)
    expect(server.model!.answers).toBeLessThanOrEqual(11)
  })

  it('sends an answer again when the server refused it because of an erase', async () => {
    const server = new Server()
    server.since = new Date(MONDAY - DAY).toISOString()
    const phone = new Phone(server).open()
    const loading = phone.core.start(bank)
    ask(phone.core); phone.core.moveOn()
    void phone.core.flush('leaving')
    await run(loading)
    await wait(3000)
    expect(server.rows.size).toBe(1)
    expect(phone.unsent()).toEqual([])
    expect(answers(phone)).toBe(1)
  })

  it('goes on when someone starts over while the mind is made again', async () => {
    const server = new Server(), phone = new Phone(server)
    server.online = false
    phone.open()
    await run(phone.core.start(bank))
    drive(phone)
    server.online = true
    phone.core.pull(0)
    await wait(8)
    phone.core.setContext(1, MONDAY + 5 * DAY, false)
    await wait(30_000)
    expect(phone.core.mind).toBeTruthy()
    drive(phone)
    expect(answers(phone)).toBe(1)
  })
})

describe('small things', () => {
  it('pauses measuring on every device, whatever they were doing', () => {
    const plain = freshState(), paused: State = { ...freshState(), signals: 'off', signalsAt: '2026-12-22T10:00:00.000Z' }
    expect(mergeStates(plain, paused).signals).toBe('off')
    expect(mergeStates(paused, plain).signals).toBe('off')
    /* Switched on again later, on the other device. */
    const on: State = { ...freshState(), signals: undefined, signalsAt: '2026-12-22T11:00:00.000Z' }
    expect(mergeStates(paused, on).signals).toBeUndefined()
    expect(mergeStates(on, paused).signals).toBeUndefined()
    /* Also when one of them started over in between. */
    expect(mergeStates({ ...plain, epoch: 1 }, paused)).toMatchObject({ epoch: 1, signals: 'off' })
    expect(mergeStates(paused, { ...plain, epoch: 1 })).toMatchObject({ epoch: 1, signals: 'off' })
  })
  it('knows when the test is', () => {
    const s = freshState()
    expect(testTime({ ...s, testDate: '2026-12-29' }, '2026-12-22')).toBe(new Date(2026, 11, 29, 10).getTime())
    expect(testTime(s, '2026-12-28')).toBe(new Date(2027, 0, 4, 10).getTime())
    expect(testTime({ ...s, testDate: '2026-12-01' }, '2026-12-22')).toBe(new Date(2026, 11, 29, 10).getTime())
    expect(testWhen({ ...s, testDate: '2026-12-29' }, '2026-12-22')).toBe('on test day')
    expect(testWhen({ ...s, testDate: '2026-12-01' }, '2026-12-22')).toBe('in a week')
    expect(testWhen({ ...s, testDate: '2026-12-22' }, '2026-12-22')).toBe('today')
    expect(testWhen({ ...s, testDate: '2027-01-01' }, '2026-12-31')).toBe('tomorrow')
  })
  it('keeps the topic pages in step', () => {
    const { q, fact } = bank.question.get('stop.1')!
    const s = factMark(factMark(freshState(), fact, q, false, '2026-12-22'), fact, q, true, '2026-12-23')
    expect(s.bank![fact.id]).toEqual({ n: 2, r: 1, ok: true, on: '2026-12-23', q: q.id })
  })
  it('stops retrying finish() after one failed attempt offline, and drains multi-batch queues cleanly', async () => {
    let calls = 0
    await drainSync(() => false, () => 5, async () => { calls++; return false }, 1)
    expect(calls).toBe(1)

    let left = 5
    let okCalls = 0
    await drainSync(() => false, () => left, async () => { okCalls++; left = Math.max(0, left - 2); return true }, 1)
    expect(left).toBe(0)
    expect(okCalls).toBe(3)
  })
  it('caches the event queue in memory and invalidates on dropQueueCache or write(k, null)', () => {
    const key = 'trip:u-cache:events'
    const sample = [{ id: 'e1', at: '2026-12-22T10:00:00.000Z', type: 'open', data: {} }]
    write(key, JSON.stringify(sample))
    dropQueueCache(key)
    const first = readQueue(key)
    expect(first).toEqual(sample)
    expect(readQueue(key)).toBe(first)
    write(key, JSON.stringify([...sample, { id: 'e2', at: '2026-12-22T10:01:00.000Z', type: 'tap', data: {} }]))
    expect(readQueue(key)).toBe(first)
    dropQueueCache(key)
    expect(readQueue(key)).toHaveLength(2)
    write(key, null)
    expect(readQueue(key)).toEqual([])
    dropQueueCache(key)
  })
  it('computes forecast lazily on demand instead of synchronously on every answer', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    const spy = vi.spyOn(phone.core.mind!.brain, 'exam')
    for (let i = 0; i < 4; i++) drive(phone)
    expect(spy).not.toHaveBeenCalled()
    const first = phone.core.forecast
    expect(first).toBeTruthy()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(phone.core.forecast).toBe(first)
    expect(spy).toHaveBeenCalledTimes(1)
    drive(phone)
    expect(spy).toHaveBeenCalledTimes(1)
    const second = phone.core.forecast
    expect(second).not.toBe(first)
    expect(spy).toHaveBeenCalledTimes(2)
  })
  it('saves the first model snapshot after 10 answers and every 25 answers thereafter', async () => {
    const server = new Server(), phone = new Phone(server).open()
    await run(phone.core.start(bank))
    for (let i = 0; i < 10; i++) drive(phone)
    await wait(4000)
    expect(server.model?.answers).toBe(10)
    for (let i = 0; i < 20; i++) drive(phone)
    await wait(4000)
    expect(server.model?.answers).toBe(10)
    for (let i = 0; i < 5; i++) drive(phone)
    await wait(4000)
    expect(server.model?.answers).toBe(35)
  })
})

describe('fast parallel startup and inline delta catch-up', () => {
  it('prefetches GET /api/learn during warm() before bank arrives and reuses it in start()', async () => {
    const requests: string[] = []
    const server = new Server()
    const origSend = server.send
    server.send = (async (path: string, body?: unknown) => {
      requests.push(path)
      return origSend(path, body)
    }) as World['send']

    const phone = new Phone(server).open()
    phone.core.warm()
    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatch(/^learn\?epoch=0&old=1&catchup=1&version=/)

    /* Starting with bank reuses the already-prefetched GET /api/learn instead of firing a second one. */
    await run(phone.core.start(bank))
    expect(requests.filter((p) => p.startsWith('learn?'))).toHaveLength(1)
  })

  it('absorbs inline delta from GET /api/learn without a follow-up POST /api/learn or wasted newMind()', async () => {
    const server = new Server()
    const first = new Phone(server).open()
    await run(first.core.start(bank))
    for (let i = 0; i < 10; i++) drive(first, i % 3 > 0)
    await wait(4000)
    for (let i = 0; i < 3; i++) drive(first, i % 2 === 0)
    await wait(4000)
    /* Snapshot was saved at 10 answers, leaving 3 un-snapshotted signals in server.rows. */
    expect(server.model?.answers).toBe(10)
    expect(server.rows.size).toBe(13)

    const ware = await import('../src/lib/brainware')
    const newMindSpy = vi.fn(ware.newMind)
    const wrappedWare = { ...ware, newMind: newMindSpy }

    let posts = 0
    const deltaSend = (async (path: string, body?: unknown) => {
      if (path.startsWith('learn?')) {
        const q = new URLSearchParams(path.slice(6))
        expect(q.get('catchup')).toBe('1')
        expect(q.get('version')).toBe(ware.MIND_VERSION)
        const seen = server.model!.seen
        const delta = [...server.rows.values()]
          .filter((s) => s.epoch === 0 && s.seq > (seen[s.visit] ?? 0))
          .sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq)
        return { since: server.since, recent: [...server.rows.values()].slice(-60), model: structuredClone(server.model), old: [], delta: structuredClone(delta), more: false }
      }
      posts++
      return server.send(path, body)
    }) as World['send']

    const second = new Phone({ ...server, send: deltaSend } as Server).open(freshState(), async () => wrappedWare)
    second.core.warm()
    await run(second.core.start(bank))
    await wait(3000)
    expect(answers(second)).toBe(13)
    expect(posts).toBe(0)
    expect(newMindSpy).not.toHaveBeenCalled()
  })

  it('has all saved answers in, oldest first, before a new one counts', async () => {
    const server = new Server(), first = new Phone(server).open()
    server.page = 40
    await run(first.core.start(bank))
    for (let day = 0; day < 4; day++) { clock.t = MONDAY + day * DAY; for (let i = 0; i < 30; i++) drive(first, i % 4 > 0); await wait(3000) }
    first.close(); await wait(2000)
    /* An update cannot read the saved models any more, so they are made again from the 120 answers. Meanwhile someone goes on. */
    server.model = { ...server.model!, version: 'before the update' }
    clock.t += 60_000
    const phone = new Phone(server).open(), start = phone.core.start(bank)
    await wait(8)
    expect(phone.core.mind).toBeUndefined()
    ask(phone.core)
    await run(start); await wait(5000)
    const { brain, line } = phone.core.mind!, days = line.map((p) => p.at)
    expect(brain.n).toBe(121); expect(days.length).toBeGreaterThan(10)
    expect(days).toEqual([...days].sort((a, b) => a - b))
  })

  it('keeps what it has when the connection drops halfway, and gets the rest later', async () => {
    const server = new Server(), first = new Phone(server).open()
    server.page = 10
    await run(first.core.start(bank))
    for (let i = 0; i < 25; i++) drive(first)
    await wait(3000)
    server.model = null
    let asked = 0
    const send = (async (path: string, body?: unknown) => { if (asked++ === 2) throw new ApiError(0, 'offline'); return server.send(path, body) }) as World['send']
    const phone = new Phone({ ...server, send } as Server).open()
    await run(phone.core.start(bank))
    expect(answers(phone)).toBe(20)
    await wait(40_000)
    expect(answers(phone)).toBe(25)
  })

  it('chains POST /api/learn when GET /api/learn reports more: true or when model version fails to load', async () => {
    const server = new Server()
    const first = new Phone(server).open()
    await run(first.core.start(bank))
    for (let i = 0; i < 6; i++) drive(first)
    await wait(4000)
    expect(server.rows.size).toBe(6)

    const all = [...server.rows.values()].sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq)

    /* Case 1: delta returns first 3 with more: true -> client follows up with POST /api/learn for the rest. */
    let postsMore = 0
    const moreSend = (async (path: string, body?: unknown) => {
      if (path.startsWith('learn?')) {
        return { since: server.since, recent: structuredClone(all), model: null, old: [], delta: structuredClone(all.slice(0, 3)), more: true }
      }
      postsMore++
      return server.send(path, body)
    }) as World['send']
    const phoneA = new Phone({ ...server, send: moreSend } as Server).open()
    await run(phoneA.core.start(bank))
    expect(answers(phoneA)).toBe(6)
    await wait(3000)
    expect(answers(phoneA)).toBe(6)
    expect(postsMore).toBeGreaterThan(0)

    /* Case 2: the server's model has the right version but cannot be read, and nothing came after it. Then all answers are fetched from the start. */
    const { MIND_VERSION } = await import('../src/lib/brainware')
    let postsMismatch = 0
    const mismatchSend = (async (path: string, body?: unknown) => {
      if (path.startsWith('learn?')) {
        return { since: server.since, recent: structuredClone(all), model: { version: MIND_VERSION, answers: 6, seen: { [all[0].visit]: 6 }, data: { v: 'broken' } }, old: [], delta: [], more: false }
      }
      postsMismatch++
      return server.send(path, body)
    }) as World['send']
    const phoneB = new Phone({ ...server, send: mismatchSend } as Server).open()
    await run(phoneB.core.start(bank))
    await wait(3000)
    expect(answers(phoneB)).toBe(6)
    expect(postsMismatch).toBeGreaterThan(0)
  })
})

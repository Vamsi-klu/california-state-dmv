/*
 * Random play around the real sync core: three devices, sometimes with two tabs, answer questions while connections drop, replies get lost,
 * pages are reloaded, clocks are wrong, and the learner erases everything or starts over. Only the models, the server and time are stand-ins.
 * In the end every answer has to be on the server once, and in every mind once. A seed always plays the same round.
 */
import { BANK } from '../bank/index.ts'
import { ApiError } from '../src/lib/account'
import { indexBank } from '../src/lib/bank'
import { Core } from '../src/lib/instructor'
import type { World } from '../src/lib/instructor'
import type { How, Signal } from '../src/lib/signals'

const bank = indexBank(BANK)
const QUESTIONS = [...bank.question.values()].map((x) => x.q)
const START = Date.UTC(2026, 11, 22, 8), TEST = START + 5 * 86_400_000
const HOW: How = { first: 1, switches: 0, looks: 0, away: 0, idle: 0, scrolls: 0, input: 'touch', trace: [] }
const numbers = (seed: number) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32 }

export interface Rules { /** Some devices have a second tab. */ tabs?: boolean; /** The learner sometimes erases everything, or starts over. */ erase?: boolean; /** Clocks can be wrong by up to ten minutes. */ clocks?: boolean; /** The instructor can take seconds to load, and gets new versions. */ slow?: boolean; steps?: number }

/** Time that only moves when it is told to. */
class Clock {
  t = START
  private jobs: { at: number; id: number; f: () => void }[] = []
  private id = 1
  private cpu = 0
  private real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout, now: performance.now }
  constructor(r: () => number) {
    globalThis.setTimeout = ((f: () => void, ms = 0) => { this.jobs.push({ at: this.t + Math.max(0, ms), id: ++this.id, f }); return this.id }) as never
    globalThis.clearTimeout = ((id: number) => { this.jobs = this.jobs.filter((x) => x.id !== id) }) as never
    /* Long work is cut into slices at random places. */
    performance.now = () => (this.cpu += r() < 0.25 ? 13 : 0)
  }
  stop() { globalThis.setTimeout = this.real.set; globalThis.clearTimeout = this.real.clear; performance.now = this.real.now }
  async go(ms: number) {
    const end = this.t + ms, settle = () => new Promise<void>((r) => setImmediate(r))
    for (await settle(); ; await settle()) {
      const next = this.jobs.sort((a, b) => a.at - b.at || a.id - b.id)[0]
      if (!next || next.at > end) break
      this.jobs.shift(); this.t = Math.max(this.t, next.at); next.f()
    }
    this.t = Math.max(this.t, end)
  }
}

interface Got { at: number; guessed: boolean; read: boolean }
/** A mind that only remembers which answers it took in. */
const mindOf = (got: Got[]) => ({
  course: { units: [{ id: 'x', topic: 0 }], topics: ['t'] }, habits: {}, line: [], coach: { used: [0, 0], check() {}, reward: () => 0, study() {}, stop() {}, decide: () => null },
  brain: {
    got, traces: [] as unknown[], sitting: { last: 0, n: 0 }, get n() { return got.length }, unitsOf: () => [0], train() {}, exam: () => ({ pass: 0.5, low: 0, high: 1, score: 20 }),
    observe(a: { at: number; guessed: boolean; dwell?: number; move: number }) { got.push({ at: a.at, guessed: a.guessed, read: a.dwell !== undefined }); this.traces[0] = { at: a.at, move: a.move }; return { said: {}, p: 0.5, before: 0.5, given: 0.5, after: 0.5, gain: 0 } },
    amend: () => ({ given: 0.5, after: 0.5, gain: 0 }),
  },
})
type FakeMind = ReturnType<typeof mindOf>
const wareOf = (v: string) => ({ MIND_VERSION: v, MOVES: ['repair', 'refresh'], addHabit() {}, addPoint() {}, newMind: () => mindOf([]), saveMind: (m: FakeMind) => ({ v, got: m.brain.got }), loadMind: (_: unknown, s: { v: string; got: Got[] } | null) => (s?.v === v ? mindOf(structuredClone(s.got)) : null) })

/** The rules of server/app.ts. */
class Server {
  rows = new Map<string, Signal>()
  model: { epoch: number; answers: number; seen: Record<string, number>; data: { got: Got[] } } | null = null
  since: string | null = null
  constructor(private clock: Clock) {}
  answer(path: string, b: { epoch: number; since: string | null; signals: Signal[]; seen: Record<string, number> | null; model?: { answers: number; seen: Record<string, number>; data: { got: Got[] } } }) {
    const always = () => ({ since: this.since, now: this.clock.t })
    if (path.startsWith('learn?')) return { ...always(), model: this.model?.epoch === Number(new URLSearchParams(path.slice(6)).get('epoch')) ? { version: 'x', ...this.model } : null, old: [] }
    if (path === 'forget') { this.rows.clear(); this.model = null; this.since = new Date(this.clock.t).toISOString(); return { ok: true, ...always() } }
    if (b.since === this.since) {
      for (const s of b.signals) { const k = `${s.visit} ${s.seq}`; if (s.edit! >= (this.rows.get(k)?.edit ?? 0)) this.rows.set(k, s) }
      const m = this.model
      if (b.model && (!m || b.epoch > m.epoch || (b.epoch === m.epoch && b.model.answers >= m.answers))) this.model = { epoch: b.epoch, ...b.model }
    }
    const { seen } = b
    const news = !seen ? [] : [...this.rows.values()].filter((s) => s.epoch === b.epoch && s.seq > (seen[s.visit] ?? 0)).sort((x, y) => x.visit.localeCompare(y.visit) || x.seq - y.seq)
    return { signals: news.slice(0, 7), more: news.length > 7, ...always() }
  }
}

class Device {
  store = new Map<string, string>()
  tabs: Core[] = []
  online = true
  era = 0
  /** How wrong its clock is. */
  off = 0
}

export const play = async (seed: number, rules: Rules = {}): Promise<{ wrong: string[]; log: string[] }> => {
  const r = numbers(seed * 7919), pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)]
  const clock = new Clock(r)
  try {
    const server = new Server(clock), log: string[] = [], erased: number[] = []
    const devices = [new Device(), new Device(), new Device()], name = (d: Device) => 'ABC'[devices.indexOf(d)]
    const given: { id: string; t: number; at: number; era: number; read: boolean; guessed: boolean }[] = []
    let calm = false, era = 0, version = 1
    const note = (s: string) => log.push(`${((clock.t - START) / 1000).toFixed(2)} ${s}`)
    if (rules.clocks) for (const d of devices) d.off = pick([0, -600_000, 600_000, -90_000, 45_000])

    const open = (d: Device) => {
      const mine = `v${rules.slow && r() < 0.2 ? ++version : version}`, sleep = (ms: number) => new Promise<void>((f) => setTimeout(f, ms)), lag = () => sleep(pick([10, 20, 60, 300, 1500]))
      const live = () => d.tabs.includes(core), never = new Promise<never>(() => {})
      const world: World = {
        send: (async (path: string, body?: unknown) => {
          const text = JSON.stringify(body ?? null), luck = calm ? 1 : r()
          await lag()
          if (!d.online || luck < 0.05) { if (!live()) return never; throw new ApiError(0, 'offline') }
          const reply = JSON.stringify(server.answer(path, JSON.parse(text)))
          await lag()
          if (!live()) return never
          if (!d.online || luck < 0.1) throw new ApiError(0, 'the reply got lost')
          return JSON.parse(reply)
        }) as World['send'],
        get: (k) => d.store.get(k) ?? null, names: (start) => [...d.store.keys()].filter((k) => k.startsWith(start)),
        set: (k, v) => {
          if (!live()) return
          if (v === null) d.store.delete(k); else d.store.set(k, v)
          if (v && k.includes(':signals:')) for (const t of d.tabs) if (t !== core) setTimeout(() => { if (d.tabs.includes(t)) t.adopt() }, 1)
        },
        now: () => clock.t + d.off, idle: (f) => { setTimeout(() => { if (live()) f() }, 5) }, screen: () => 'phone',
        load: async () => { await sleep(rules.slow ? pick([1, 50, 2000, 9000]) : 1); return wareOf(mine) as never },
      }
      const core: Core = new Core('u', () => {}, world)
      d.tabs.push(core)
      core.setContext(d.era, TEST, false)
      void core.start(bank)
      return core
    }
    const close = (d: Device, t: Core) => { t.hide(); t.keep(); void t.flush('leaving'); d.tabs = d.tabs.filter((x) => x !== t); clearTimeout(t['timer']); clearTimeout(t['keeper']) }

    open(devices[0]); open(devices[1])
    for (let i = 0; i < (rules.steps ?? 40); i++) {
      const d = pick(devices), t = pick(d.tabs) as Core | undefined, x = r()
      if (!t) { note(`${name(d)} opens`); open(d); await clock.go(pick([0, 100, 1500])) }
      else if (x < 0.5) {
        clock.t += 1 + Math.floor(r() * 3000)
        const test = r() < 0.15
        t.answered({ q: pick(QUESTIONS), ok: r() < 0.7, given: '', ms: 2000, where: test ? 'test' : 'topics', how: HOW })
        const [row] = t.recent, g = { id: `${row.visit} ${row.seq}`, t: clock.t, at: Date.parse(row.at), era: row.epoch, read: false, guessed: false }
        given.push(g); note(`${name(d)} answers #${row.seq}${test ? ' in a test' : ''}`)
        await clock.go(pick([0, 50, 900, 2500]))
        const still = () => t['open']?.row === row
        if (r() < 0.2 && still()) { t.guessed(); g.guessed = true; note(`${name(d)} guessed`); await clock.go(pick([0, 50, 1600])) }
        if (r() < 0.8) { g.read = still(); t.moveOn(); await clock.go(pick([0, 50, 1700])) }
      } else if (x < 0.62) { d.online = !d.online; note(`${name(d)} ${d.online ? 'online' : 'offline'}`); if (d.online) for (const y of d.tabs) y.pull(0); await clock.go(pick([0, 200, 3000])) }
      else if (x < 0.74) { note(`${name(d)} reloads`); close(d, t); await clock.go(pick([0, 50, 2000])); open(d); await clock.go(pick([0, 30, 1500])) }
      else if (x < 0.78) { note(`${name(d)} closes`); close(d, t); await clock.go(300) }
      else if (x < 0.83 && rules.erase) {
        if (!t.mind || t['open']) continue
        const { since } = server
        let over = false
        t.forget().catch(() => {}).finally(() => { over = true })
        while (!over) await clock.go(20)
        if (server.since !== since) { erased.push(Date.parse(server.since!)); note(`${name(d)} erased everything`) }
        await clock.go(pick([1, 100, 2000]))
      } else if (x < 0.86 && rules.erase) { d.era = era = Math.max(...devices.map((y) => y.era)) + 1; for (const y of d.tabs) y.setContext(era, TEST, false); note(`${name(d)} starts over`); await clock.go(pick([0, 100, 2000])) }
      else if (x < 0.9) { if (rules.tabs && d.tabs.length < 2) { note(`${name(d)} opens a second tab`); open(d); await clock.go(pick([0, 100, 1500])) } }
      else if (x < 0.95) { note(`${name(d)} is hidden for a while`); t.hide(); t.keep(); void t.flush('leaving'); await clock.go(pick([100, 2000, 21_000])); t.show(); t.pull() }
      else await clock.go(pick([1000, 5000, 25_000]))
    }

    /* Everybody is online again, and time passes. */
    calm = true
    for (const d of devices) { d.online = true; d.era = era; if (!d.tabs.length) open(d); for (const t of d.tabs) t.setContext(era, TEST, false) }
    await clock.go(12_000)
    for (const d of devices) for (const t of d.tabs) { const row = t['open']?.row, g = row && given.find((y) => y.id === `${row.visit} ${row.seq}`); if (g) g.read = true; t.moveOn() }
    for (let i = 0; i < 4; i++) { await clock.go(25_000); for (const d of devices) for (const t of d.tabs) t.pull(0) }
    await clock.go(10_000)

    /* With wrong clocks, answers within three seconds of an erase may go either way. */
    const unsure = given.filter((g) => rules.clocks && erased.some((e) => Math.abs(e - g.t) < 3000)), last = Math.max(-Infinity, ...erased)
    const want = given.filter((g) => g.t > last && !unsure.includes(g)), wrong: string[] = []
    const lost = want.filter((g) => !server.rows.has(g.id)).length, back = [...server.rows.keys()].filter((k) => ![...want, ...unsure].some((g) => g.id === k)).length
    if (lost) wrong.push(`${lost} answers never reached the server`)
    if (back) wrong.push(`${back} erased answers are back on the server`)
    const stale = want.filter((g) => { const s = server.rows.get(g.id); return s && ((g.read && s.dwell === undefined) || (g.guessed && !s.guessed)) }).length
    if (stale) wrong.push(`${stale} rows on the server are an old version`)
    const now = want.filter((g) => g.era === era).map((g) => g.at), maybe = new Set([...now, ...unsure.map((g) => g.at)])
    for (const d of devices) for (const t of d.tabs) {
      const got = (t.mind as unknown as FakeMind | undefined)?.brain.got.map((g) => g.at)
      if (!got) { wrong.push(`${name(d)} has no mind`); continue }
      const missing = now.filter((a) => !got.includes(a)).length, twice = got.length - new Set(got).size, extra = got.filter((a) => !maybe.has(a)).length
      if (missing || twice || extra) wrong.push(`the mind on ${name(d)} misses ${missing}, counts ${twice} twice, and has ${extra} too many`)
    }
    if (server.model?.epoch === era && server.model.data.got.some((g) => !maybe.has(g.at))) wrong.push('the saved mind knows something that was erased')
    return { wrong, log }
  } finally { clock.stop() }
}

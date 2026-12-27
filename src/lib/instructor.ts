import { useEffect, useMemo, useReducer, useState } from 'react'
import type { Fact } from '../../bank/types.ts'
import type { Answer, Forecast, Kind, Step } from '../brain/brain'
export type { Forecast }
import type { Decision, Move } from '../brain/coach'
import type { Mind } from '../brain/mind'
import { CONCEPT, QUESTION } from '../data'
import type { Question } from '../data'
import { api, keys, names, read, write } from './account'
import type { Account } from './account'
import { pickVariant } from './bank'
import type { Loaded } from './bank'
import { EXAM_PASS, addDays, localDate, pickQuestion, touch } from './engine'
import type { State } from './engine'
import type { How, Signal } from './signals'

/** The instructor as screens see it. It lives in App.tsx and hears about every answer anywhere in the app. */
export interface Instructor {
  /** Missing while it loads. It changes in place, so redraw when `tick` changes. */
  mind?: Mind
  /** Goes up with every change. */
  tick: number
  error?: string
  /** The latest answers from any device, newest first, at most 60. */
  recent: Signal[]
  /** When the exam is: the saved test date at 10 in the morning, or a week from now. */
  test: number
  /** The learner turned off everything except right and wrong. */
  paused: boolean
  /** The exam forecast for test day, computed lazily when read. */
  forecast?: Forecast
}
/** What the coach chose to ask next. */
export interface Pick { d: Decision; move: Move; q: Question; /** Missing for a handbook rule that the 20 tests skip. */ fact?: Fact; taught: boolean }
export interface Answered { q: Question; ok: boolean; given: string; ms: number; where: string; how: How; pick?: Pick; /** The other rules on the revision card before it, which get no question. */ card?: string[] }
interface OldAnswer { at: string; q: string; rule: string; ok: boolean; ms?: number; where?: string }
/** A mind and exactly what is in it: from each visit every answer up to that number, of one era, given after the last erase. */
interface Held {
  era: number
  since: string | null
  seen: Record<string, number>
  /** False when it was made without a connection, so answers from before may be missing. */
  whole: boolean
  /** Answers in the copy that the server has. */
  sent: number
  mind: Mind
}
type Kept = Omit<Held, 'mind'> & { mind: unknown; recent: Signal[]; cards: Record<string, number>; behind: number }
interface Open { row: Signal; step?: Step; since: number; away: number; hidden?: number; pick?: Pick }
type Result = { given: number; after: number; gain: number; z?: number }
/** `now` is the server's clock. */
interface Reply { signals: Signal[]; more: boolean; since?: string | null; now?: number }
interface ModelReply {
  model: { version: string; answers: number; seen: Record<string, number>; data: unknown } | null
  old?: OldAnswer[]
  recent?: Signal[]
  delta?: Signal[]
  more?: boolean
  since?: string | null
  now?: number
}
type Ware = typeof import('./brainware')
declare const __MIND_VERSION__: string | undefined
const mindVersion = (): string | undefined => (typeof __MIND_VERSION__ === 'string' ? __MIND_VERSION__ : undefined)

const RECENT = 60
const SEND = 100
/** Cap leaving batches so concurrent sync + learn stay well inside the browser's 64 KiB keepalive budget. */
const LEAVING_ROWS = 15
const LEARN_KEEPALIVE_MAX = 24_000
/** First server model snapshot happens after 10 answers, then every 25 answers thereafter. */
const FIRST_MODEL = 10
const MODEL_EVERY = 25
/** Waiting answers this browser holds on to when it is offline for long. */
const MAX_WAITING = 1500
const HOUR = 3_600_000
const SITTING = 20 * 60_000
/** Seconds after which a right answer no longer comes from the card that was just read. */
const CARD_LASTS = 30 * 60
/** Until the next try, after the server could not be reached. */
const LATER = 20_000
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** "Start over" begins a new era. Answers from an older one no longer count. */
export const eraOf = (s: State): number => s.epoch ?? 0
const dated = (s: State, today: string) => !!s.testDate && s.testDate >= today
export const testTime = (s: State, today = localDate()): number => {
  const [y, m, d] = (dated(s, today) ? s.testDate! : today).split('-').map(Number)
  return new Date(y, m - 1, d + (dated(s, today) ? 0 : 7), 10).getTime()
}
/** The moment the forecast is about, in words. */
export const testWhen = (s: State, today = localDate()): string =>
  !dated(s, today) ? 'in a week' : s.testDate === today ? 'today' : s.testDate === addDays(today, 1) ? 'tomorrow' : 'on test day'

const parse = <T,>(raw: string | null): T | undefined => { try { return (JSON.parse(raw ?? 'null') as T | null) ?? undefined } catch { return undefined } }
const round = (x: number, by = 1e4) => Math.round(x * by) / by
const lettersIn = (q: Question): number => q.q.length + (q.kind === 'mc' ? q.a.join('').length : q.kind === 'order' ? q.steps.join('').length : 0)
/** Tests show results only at the end, and turn sliders into three choices. */
const isTest = (where?: string) => where === 'test' || where === 'exam'
const hourOf = (d: Date) => d.getHours() + d.getMinutes() / 60
const screenKind = (): Signal['screen'] => (!matchMedia('(pointer: coarse)').matches ? 'desktop' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet')

/** Everything the core needs from the outside, so tests can run it without a browser. */
export interface World {
  send: typeof api
  get: (k: string) => string | null
  set: (k: string, v: string | null) => void
  /** The names in the browser's storage that start like this. */
  names: (start: string) => string[]
  now: () => number
  /** Runs work when nothing else is going on. */
  idle: (f: (deadline?: IdleDeadline) => void) => void
  screen: () => Signal['screen']
  load: () => Promise<Ware>
}
let cachedWare: Ware | undefined
let sharedWare: Promise<Ware> | undefined
const loadBrainware = (): Promise<Ware> => {
  if (cachedWare) return Promise.resolve(cachedWare)
  return (sharedWare ??= import('./brainware').then((w) => { cachedWare = w; return w }, (e) => { sharedWare = undefined; throw e }))
}
/** Preloads the brainware chunk in the background (for example while the login screen is open). */
export const warmBrainware = () => { void loadBrainware().catch(() => {}) }

const browser: World = {
  send: api, get: read, set: write, names, now: () => Date.now(), screen: screenKind, load: loadBrainware,
  idle: (f) => { if ('requestIdleCallback' in globalThis) requestIdleCallback((d) => f(d), { timeout: 600 }); else setTimeout(() => f(), 50) },
}

/**
 * Hears every answer, keeps the learner's mind model up to date in this browser, and stores the signals on the server.
 *
 * The signals are the truth, and the mind can always be made again from them. Three rules keep it that way with several tabs,
 * several devices, and no connection:
 * - Each time the app is opened is a visit with its own numbering: 1, 2, 3. So "up to number 7 of that visit" says exactly which answers a mind holds.
 * - A mind also says which era it belongs to ("Start over" begins a new one) and since which erase. When either has moved on, it is thrown away.
 * - A row leaves this browser only when the server has said that it is stored.
 */
export class Core {
  recent: Signal[] = []
  error?: string
  /** When an answer last came in, from here or from another device. */
  heard = 0
  readonly visit: string = crypto.randomUUID()
  private k: ReturnType<typeof keys>
  private world: World
  private changed: () => void
  private ware?: Ware
  private loadingWare?: Promise<Ware>
  private pendingLearn?: { era: number; sent: number; promise: Promise<ModelReply> }
  private bank?: Loaded
  private held?: Held
  private _forecast?: Forecast
  private forecastDirty = true
  private lineDirty = false
  private lineAt = 0
  private era = 0
  private testAt = 0
  private paused = false
  /** When this learner last erased everything. Undefined until this visit has heard anything about it. */
  private since?: string | null
  /** How far this device's clock is behind the server's, in milliseconds. Zero unless it is surely wrong. */
  private behind = 0
  /** Every answer of this visit, and how many there were. */
  private mine: Signal[] = []
  private made = 0
  /** Those that the server does not have yet, by number. The browser's storage has a copy. */
  private waiting = new Map<number, Signal>()
  private open?: Open
  /** Answers from another device came in while one was still open here. */
  private missed = false
  /** When the card of a rule was last read in this browser. */
  private cards: Record<string, number> = {}
  private busy = 0
  private starting = false
  private ended = false
  /** The latest question bank. It can change while an older one is still loading. */
  private want?: Loaded
  /** The mind changed after it was last saved here. */
  private unsaved = false
  private pulledAt = 0
  private sit = { last: 0, n: 0 }
  private timer?: ReturnType<typeof setTimeout>
  private keeper?: ReturnType<typeof setTimeout>

  constructor(user: string, changed: () => void, world: World = browser) { this.k = keys(user); this.changed = changed; this.world = world }

  get mind(): Mind | undefined { return this.held?.mind }
  /** The exam forecast for test day, computed lazily when read. */
  get forecast(): Forecast | undefined {
    if (!this.mind) return undefined
    if (this.forecastDirty || !this._forecast) {
      this._forecast = this.mind.brain.exam(this.test, EXAM_PASS)
      this.forecastDirty = false
    }
    return this._forecast
  }
  /** The moment to be ready for. Never less than two hours away, so planning still makes sense on the day itself. */
  get test(): number { return Math.max(this.testAt, this.world.now() + 2 * HOUR) }

  setContext(era: number, testAt: number, paused: boolean) {
    const moved = this.testAt !== testAt
    this.paused = paused; this.testAt = testAt
    if (era !== this.era) { this.era = era; this.renew() } else if (moved) this.dirtyForecast()
  }

  /* ---------- What still counts ---------- */

  private current(h: { era: number; since: string | null }): boolean { return h.era === this.era && h.since === (this.since ?? null) }
  /** Whether an answer was given after the last erase. One from a visit that knew of it always counts. For others the clock decides. */
  private fresh(r: Signal): boolean { return !this.since || r.under === this.since || Date.parse(r.at) + this.behind > Date.parse(this.since) }

  /** Every reply tells when the learner last erased everything, maybe on another device. Nothing from before that counts. True when it is news. */
  private hear(r: { since?: string | null; now?: number }, sent = 0): boolean {
    /* The server wrote its time somewhere between sending and now. */
    if (r.now) this.behind = Math.max(0, r.now - this.world.now()) || Math.min(0, r.now - sent)
    const { since } = r
    if (since === undefined || (this.since !== undefined && (since ?? '') <= (this.since ?? ''))) return false
    this.since = since
    const all = this.waiting.size
    this.mine = this.mine.filter((x) => this.fresh(x))
    for (const [n, x] of this.waiting) if (!this.fresh(x)) this.waiting.delete(n)
    if (this.waiting.size !== all) this.keepWaiting()
    if (this.held ? !this.current(this.held) : since) this.renew()
    return true
  }
  /** A new era, or an erase. Goes on with an empty mind and the answers that still count. What other devices know comes with the next reply. */
  private renew() {
    const counts = (r: Signal) => r.epoch === this.era && this.fresh(r)
    /* An answer that is still open keeps its reading time, but it can no longer correct a mind that is gone. */
    if (this.open) { if (counts(this.open.row)) this.open.step = undefined; else this.open = undefined }
    this.recent = this.recent.filter(counts)
    if (!this.held || !this.ware || !this.bank) return
    const held: Held = this.held = { era: this.era, since: this.since ?? null, seen: {}, whole: true, sent: 0, mind: this.ware.newMind(this.bank) }
    for (const r of this.mine) if (r.epoch === held.era) this.absorb(r, held)
    if (this.made) held.seen[this.visit] = this.made
    this.dirtyForecast(); this.lineDirty = false; this.unsaved = true; this.keep(); this.changed()
    this.soon(200, true)
  }

  /* ---------- Loading ---------- */

  private fetchLearn(era: number, version = this.ware?.MIND_VERSION ?? mindVersion()) {
    const sent = this.world.now()
    const qs = `learn?epoch=${era}&old=1&catchup=1${version ? `&version=${encodeURIComponent(version)}` : ''}`
    const promise = this.world.send<ModelReply>(qs)
    /* Prevent unhandled rejection if abandoned by unmount or era change before `build()` awaits it. */
    promise.catch(() => {})
    return { era, sent, promise }
  }

  /** Preloads the brainware chunk and (when no local mind is saved) starts `GET /api/learn` in parallel with `GET /api/bank`. */
  warm() {
    if (this.ended) return
    if (!this.ware && this.world === browser && cachedWare) this.ware = cachedWare
    if (!this.ware && !this.loadingWare) {
      this.loadingWare = this.world.load().then((w) => { this.ware = w; return w }, (e) => { this.loadingWare = undefined; throw e })
    }
    if (!this.held && !this.pendingLearn && this.world.get(this.k.mind) === null) {
      this.pendingLearn = this.fetchLearn(this.era)
    }
  }

  async start(bank: Loaded): Promise<void> {
    this.want = bank
    if (this.starting || (this.held && this.bank?.version === bank.version)) return
    this.starting = true; this.error = undefined
    let caughtUp = false
    try {
      if (!this.ware && this.world === browser && cachedWare) this.ware = cachedWare
      const ware = (this.ware ??= await (this.loadingWare ?? this.world.load()))
      /* Done again when newer questions came in, or someone erased everything or started over in the meantime. */
      for (let ready = false, tries = 0; !ready && !this.ended; tries++) {
        if (tries > 5) throw new Error('never ready')
        const now = this.want
        if (this.held) { this.moveOn(); this.keep() }
        const kept = this.saved(ware, now)
        if (kept) {
          caughtUp = false
          ready = await this.use(kept, now) && now === this.want
        } else {
          const built = await this.build(ware, now)
          caughtUp = built.caughtUp
          ready = await this.use(built.held, now) && now === this.want
        }
      }
    } catch { this.loadingWare = undefined; this.error = 'Your instructor could not load. Check your connection and try again.' } finally { this.starting = false }
    this.changed()
    if (this.held) {
      const n = this.held.mind.brain.n
      const due = this.held.whole && Math.abs(n - this.held.sent) >= (this.held.sent === 0 ? FIRST_MODEL : MODEL_EVERY)
      const pending = this.waiting.size > 0 || this.left().some((r) => this.world.now() - Date.parse(r.at) > 30_000)
      if (caughtUp) {
        this.pulledAt = this.world.now()
        if (due || pending) this.soon(200)
      } else {
        this.soon(this.held.whole ? 200 : 50, true)
      }
    }
  }

  /** The mind as this browser last saved it. */
  private saved(ware: Ware, bank: Loaded): Held | undefined {
    const kept = parse<Kept>(this.world.get(this.k.mind))
    if (!kept) return undefined
    const { mind: data, recent = [], cards = {}, behind = 0, ...held } = kept
    this.behind ||= behind
    this.hear(kept)
    this.cards = { ...cards, ...this.cards }
    const mind = this.current(kept) ? ware.loadMind(bank, data) : null
    if (!mind) return undefined
    this.list(recent)
    return { ...held, mind }
  }
  /** A mind from the server's copy, or from every answer given so far. Without a connection it begins empty, and is made again later. */
  private async build(ware: Ware, bank: Loaded): Promise<{ held: Held; caughtUp: boolean }> {
    const era = this.era
    const req = this.pendingLearn?.era === era ? this.pendingLearn : this.fetchLearn(era, ware.MIND_VERSION)
    this.pendingLearn = undefined
    try {
      const r = await req.promise
      this.hear(r, req.sent)
      const copy = r.model ? ware.loadMind(bank, r.model.data) : null
      const mind = copy ?? ware.newMind(bank)
      const held: Held = { era, since: r.since ?? null, seen: copy ? { ...r.model!.seen } : {}, whole: true, sent: copy ? copy.brain.n : 0, mind }
      if (!copy) for await (const o of this.slowly(r.old ?? [])) this.takeOld(mind, o)
      if (this.current(held)) this.list(r.recent ?? [])
      return { held, caughtUp: Array.isArray(r.delta) && await this.readAll(held, r, copy !== null || r.model?.version !== ware.MIND_VERSION) }
    } catch { return { held: { era, since: this.since ?? null, seen: {}, whole: false, sent: 0, mind: ware.newMind(bank) }, caughtUp: false } }
  }
  /**
   * Takes in every answer the server has and this mind does not know, oldest first and page by page. All of them come before the first new one,
   * because the models learn little from an answer that is older than the last. `fits`: the first page follows on what is in this mind. Else it starts from the beginning.
   */
  private async readAll(held: Held, first: ModelReply, fits: boolean): Promise<boolean> {
    for (let page = fits ? first.delta! : [], more = !fits || !!first.more; ;) {
      for await (const r of this.slowly(page)) {
        if (!this.current(held)) return false
        if (r.visit === this.visit || r.seq <= (held.seen[r.visit] ?? 0)) continue
        this.absorb(r, held); this.list([r])
      }
      if (!more) return true
      try {
        const sent = this.world.now(), next = await this.world.send<Reply>('learn', { epoch: held.era, since: held.since, signals: [], seen: { ...held.seen, [this.visit]: this.made } })
        this.hear(next, sent)
        if (!this.current(held)) return false
        page = next.signals; more = next.more && page.length > 0
      } catch { return false }
    }
  }
  /** Goes on with this mind, once it knows every answer from this visit. False when it is out of date by then. */
  private async use(held: Held, bank: Loaded): Promise<boolean> {
    for await (const r of this.slowly(this.unknown(held))) { if (!this.current(held)) return false; this.absorb(r, held); this.list([r]) }
    if (!this.current(held) || (this.held && this.open)) return false
    if (this.made) held.seen[this.visit] = this.made
    this.held = held; this.bank = bank
    this.dirtyForecast(); this.catchUp(held.mind); this.keepSoon()
    return true
  }
  /**
   * Answers in this browser that a mind does not know. Of other visits only those that follow on: what lies between is on the server, and comes first.
   * Its own come last. More can be added while the earlier ones are taken in.
   */
  private *unknown(held: Held): Generator<Signal> {
    for (const r of this.left()) if (r.epoch === held.era && r.seq === (held.seen[r.visit] ?? 0) + 1) yield r
    for (const r of this.mine) if (r.epoch === held.era && r.seq > (held.seen[this.visit] ?? 0)) yield r
  }
  /** Hands out work in small slices, so the screen stays quick. */
  private async *slowly<T>(xs: Iterable<T>): AsyncGenerator<T> {
    let t = performance.now()
    for (const x of xs) { yield x; if (performance.now() - t > 12) { await pause(0); t = performance.now() } }
  }

  /* ---------- Answers ---------- */

  private toAnswer(r: Signal): Answer {
    const move = r.move ? this.ware!.MOVES.indexOf(r.move as Move) : -1
    return {
      at: Date.parse(r.at), about: r.about, q: r.q, kind: r.kind as Kind, chars: r.chars, hard: r.hard, ok: r.ok, ms: r.ms, first: r.first, switches: r.switches, away: r.away,
      guessed: r.guessed, dwell: r.dwell, hour: r.hour, move, taught: r.taught, shown: r.shown, card: r.card, silent: isTest(r.where),
    }
  }
  /** Takes in one answer. `live` is one that was given just now: its reading time is still to come, and the coach has already counted its own move. */
  private absorb(r: Signal, held: Held, live = false): Step | undefined {
    const { mind, seen } = held
    seen[r.visit] = Math.max(seen[r.visit] ?? 0, r.seq)
    const a = this.toAnswer(r)
    const was = mind.brain.traces[mind.brain.unitsOf(a.about)[0]]
    const step = mind.brain.observe(a, this.test, { learn: !live, now: this.world.now() })
    if (!step) return undefined
    /* Right after reading the rule it is no proof that the strategy from back then worked. */
    if (was && !a.taught) mind.coach.check(step, was.move, (a.at - was.at) / 60_000)
    this.ware!.addHabit(mind.habits, a, step, r.pos, was?.read)
    if (a.move! >= 0 && !live) mind.coach.used[a.move!]++
    if (mind.brain.n % 10 === 0) this.mark(mind, a.at)
    return step
  }
  private takeOld(mind: Mind, o: OldAnswer) {
    const q = QUESTION.get(o.q) ?? this.want!.question.get(o.q)?.q
    const at = Date.parse(o.at)
    if (!Number.isFinite(at)) return
    const kind = !q ? 'mc' : isTest(o.where) && q.kind === 'dial' ? 'mc' : q.kind
    mind.brain.observe({ at, about: q?.concept ?? o.rule, q: o.q, kind, chars: q ? lettersIn(q) : 100, hard: q?.hard, ok: o.ok, ms: o.ms, hour: hourOf(new Date(at)), silent: isTest(o.where) }, this.test, { now: this.world.now() })
  }

  /** An answer was given somewhere in the app. Returns what the instructor made of it. */
  answered = (x: Answered): Step | undefined => {
    if (this.ended) return undefined
    this.moveOn()
    const { q, how } = x
    const { held } = this, mind = held?.mind
    const at = this.world.now(), day = new Date(at)
    const unit = mind?.brain.unitsOf(q.concept)[0]
    const was = unit === undefined ? undefined : mind!.brain.traces[unit]
    /* In coaching, and when the coach shows the rule first, the question follows at once. In the plan a few cards later. */
    const card = this.cards[q.concept], shown = x.pick?.taught || x.where === 'coaching' ? 0 : card === undefined || card > at /* The clock was wrong then. */ ? undefined : Math.max(0, Math.round((at - x.ms - card) / 1000))
    if (at - this.sit.last > SITTING) this.sit.n = 0
    this.sit.n++; this.sit.last = at
    const row: Signal = {
      visit: this.visit, seq: ++this.made, under: this.since, epoch: this.era, at: day.toISOString(), about: q.concept, q: q.id, kind: isTest(x.where) && q.kind === 'dial' ? 'mc' : q.kind,
      topic: unit !== undefined ? mind!.course.topics[mind!.course.units[unit].topic] : this.want?.fact.get(q.concept)?.topic ?? CONCEPT.get(q.concept)?.topic ?? '',
      where: x.where, ok: x.ok, given: x.given, chars: lettersIn(q), hard: !!q.hard, taught: shown === undefined ? x.where === 'study' || x.where === 'review' : shown < CARD_LASTS, guessed: false,
      hour: round(hourOf(day), 100), weekday: day.getDay(), pos: this.sit.n, ...(was ? { gap: Math.max(0, Math.round((at - was.at) / 1000)) } : {}),
      ...(this.paused ? {} : { shown, card: x.card, ms: x.ms, first: how.first, switches: how.switches, looks: how.looks, away: how.away, idle: how.idle, scrolls: how.scrolls, input: how.input, replays: 0, handbook: 0, screen: this.world.screen(), trace: how.trace }),
      /* The strategy that asked goes in with the answer. Later it gets the credit when this is still remembered. */
      ...(x.pick ? { move: x.pick.move, trial: x.pick.d.trial, values: x.pick.d.values.map((v) => round(v, 1000)) } : {}),
    }
    this.mine.push(row)
    const step = held && this.absorb(row, held, true)
    if (step) {
      const { said } = step
      Object.assign(row, { p: round(step.p), pMemory: round(said.memory), pSkill: round(said.skill), pRegression: round(said.regression), pNetwork: round(said.network), before: round(step.before) })
      this.grade(row, step)
    }
    this.recent = [row, ...this.recent].slice(0, RECENT)
    this.open = { row, step, since: at, away: 0, pick: x.pick }
    this.heard = at
    if (step) this.dirtyForecast()
    this.put(row)
    /* A test shows no explanation, so there is nothing to wait for. */
    if (isTest(x.where)) this.moveOn()
    return step
  }
  private grade(row: Signal, s: Result) { Object.assign(row, { known: round(s.given), after: round(s.after), gain: round(s.gain), ...(s.z !== undefined ? { pace: round(s.z, 100) } : {}) }) }

  /** "I guessed": a right answer that should not count as knowing it. */
  guessed = (): Step | undefined => {
    const o = this.open
    if (!o || o.row.guessed) return o?.step
    o.row.guessed = true
    const more = o.step && this.mind?.brain.amend({ guessed: true }, this.test)
    if (more) { Object.assign(o.step!, more); this.grade(o.row, more); this.dirtyForecast() }
    this.put(o.row)
    return o.step
  }
  /** The card of a rule was read. */
  read(rule: string) { this.cards[rule] = this.world.now(); this.keepSoon() }
  /** Replaying the picture or opening the handbook after an answer. */
  noticed(what: 'replays' | 'handbook') { const r = this.open?.row; if (r && r[what] !== undefined) { r[what]!++; this.put(r) } }
  hide() { const o = this.open; if (o) o.hidden ??= this.world.now() }
  show() { const o = this.open; if (o?.hidden !== undefined) { o.away += this.world.now() - o.hidden; o.hidden = undefined } }

  /** The answered question left the screen. Now the reading time is known, and the coach gets its reward. */
  moveOn = () => {
    const o = this.open
    if (!o || this.ended) return
    this.show()
    this.open = undefined
    const { row, step, pick } = o, { mind } = this
    if (!this.paused && !isTest(row.where)) row.dwell = Math.min(600_000, Math.max(0, Math.round(this.world.now() - o.since - o.away)))
    if (mind && step) {
      const more = row.dwell !== undefined && mind.brain.amend({ dwell: row.dwell }, this.test)
      if (more) { Object.assign(step, more); this.grade(row, more) }
      if (pick) row.reward = round(mind.coach.reward(pick.d, step.gain, ((row.ms ?? 8000) + (row.dwell ?? 4000)) / 1000), 1000)
      this.dirtyForecast()
      this.lineDirty = true
      this.lineAt = this.world.now()
      this.world.idle((deadline) => {
        if (this.mind !== mind || this.ended) return
        mind.brain.train()
        const finishIdle = () => {
          if (this.mind !== mind || this.ended) return
          mind.coach.study()
          if (this.lineDirty && mind.brain.n > 0) { this.lineDirty = false; this.mark(mind, this.lineAt, this.forecast) }
          this.keepSoon(); this.changed()
        }
        if (!deadline || deadline.timeRemaining() < 6) this.world.idle(finishIdle)
        else finishIdle()
      })
    }
    this.put(row)
    if (this.missed) { this.missed = false; this.soon(50, true) }
  }

  /** What to ask next, and why. */
  next = (state: State): Pick | null => {
    this.moveOn()
    const { mind, bank, ware } = this
    if (!mind || !bank || !ware) return null
    const d = mind.coach.decide(this.world.now(), this.test)
    if (!d) return null
    const { id } = mind.course.units[d.unit]
    const fact = bank.fact.get(id), move = ware.MOVES[d.move]
    if (!fact && !CONCEPT.has(id)) return null
    return { d, move, fact, q: fact ? pickVariant(state, fact) : pickQuestion(state, id, 'coach'), taught: move === 'teach' }
  }
  /** The learner ended the drive. */
  stopped = () => { this.moveOn(); this.mind?.coach.stop() }

  private dirtyForecast() { this.forecastDirty = true }
  /** Adds a point to the progress line. */
  private mark(mind: Mind, at: number, f: Forecast = mind.brain.exam(this.test, EXAM_PASS, 8)) {
    const n = mind.brain.n
    if (mind.line.at(-1)?.n === n) mind.line.pop()
    this.ware!.addPoint(mind, { at, n, pass: round(f.pass), low: round(f.low), high: round(f.high), score: round(f.score, 100) })
  }
  /** Answers from another device came in. The line then ends where the forecast is now. */
  private catchUp(mind: Mind) { if (mind.brain.n > (mind.line.at(-1)?.n ?? 0)) this.mark(mind, mind.brain.sitting.last, this.forecast) }
  /** The latest answers from all devices, newest first. */
  private list(rows: Signal[]) {
    const all = new Map([...rows, ...this.recent].map((r) => [`${r.visit} ${r.seq}`, r]))
    this.recent = [...all.values()].sort((a, b) => b.at.localeCompare(a.at) || b.seq - a.seq).slice(0, RECENT)
  }

  /* ---------- Saving in this browser ---------- */

  private put(row: Signal) {
    row.edit = (row.edit ?? -1) + 1
    this.waiting.set(row.seq, { ...row })
    if (this.waiting.size > MAX_WAITING) this.waiting.delete(this.waiting.keys().next().value!)
    this.keepWaiting(); this.keepSoon(); this.soon(1500); this.changed()
  }
  private keepWaiting() {
    const rows = [...this.waiting.values()]
    this.world.set(this.k.signals + this.visit, rows.length ? JSON.stringify(rows.length > 200 ? rows.map(({ trace: _, ...r }) => r) : rows) : null)
  }
  /** Answers from other visits in this browser that the server does not have yet: another tab, or one that was closed too early. */
  private left(): Signal[] {
    return this.world.names(this.k.signals).flatMap((k) => {
      if (k === this.k.signals + this.visit) return []
      const rows = (parse<Signal[]>(this.world.get(k)) ?? []).filter((r) => this.fresh(r))
      if (!rows.length) this.world.set(k, null)
      return rows
    })
  }
  /** The server has these now. One that changed on the way goes again. */
  private stored(rows: Signal[]) {
    for (const r of rows) if (this.waiting.get(r.seq) === r) this.waiting.delete(r.seq)
    this.keepWaiting()
    for (const visit of new Set(rows.map((r) => r.visit))) {
      if (visit === this.visit) continue
      const sent = new Map(rows.filter((r) => r.visit === visit).map((r) => [r.seq, r.edit ?? 0]))
      const rest = (parse<Signal[]>(this.world.get(this.k.signals + visit)) ?? []).filter((r) => (sent.get(r.seq) ?? -1) < (r.edit ?? 0))
      this.world.set(this.k.signals + visit, rest.length ? JSON.stringify(rest) : null)
    }
  }
  private keepSoon() { this.unsaved = true; clearTimeout(this.keeper); if (!this.ended) this.keeper = setTimeout(() => this.keep(), 700) }
  /** Saves the mind here. A tab where nothing happened leaves alone what another one saved. */
  keep() {
    clearTimeout(this.keeper)
    const { held, ware } = this
    if (!held || !ware || !this.unsaved || this.ended) return
    if (this.lineDirty && held.mind.brain.n > 0) { this.lineDirty = false; this.mark(held.mind, this.lineAt || held.mind.brain.sitting.last || this.world.now(), this.forecast) }
    this.unsaved = false
    this.world.set(this.k.mind, JSON.stringify({ ...held, mind: ware.saveMind(held.mind), recent: this.recent, cards: this.cards, behind: this.behind } satisfies Kept))
  }
  /** Another tab on this account answered something. */
  adopt() { const { held } = this; if (held && !this.ended) void this.takeIn(this.unknown(held), held) }

  /* ---------- Storing on the server, and catching up with other devices ---------- */

  private soon(ms: number, pull = false) { if (pull) this.pulledAt = 0; clearTimeout(this.timer); if (!this.ended) this.timer = setTimeout(() => void this.flush(), ms) }
  /** Asks for news from other devices, at most every `every` ms. */
  pull(every = 20_000) {
    if (this.error && this.want && !this.starting) void this.start(this.want)
    if (this.world.now() - this.pulledAt >= every) this.soon(0, true)
  }

  /** `leaving` is when the page goes out of sight, `out` when the learner logs out: then answers of all tabs have to go. */
  async flush(why?: 'leaving' | 'out'): Promise<void> {
    clearTimeout(this.timer)
    if (this.ended) return
    if (!why && (this.busy || this.starting)) { this.soon(400); return }
    const { held, ware, bank } = this, epoch = this.era, since = this.since ?? null, now = this.world.now()
    /* Another tab that is still open sends its own answers. After a while it probably is not. */
    const others = why === 'leaving' ? [] : this.left().filter((r) => why === 'out' || now - Date.parse(r.at) > 30_000)
    const rows = [...this.waiting.values(), ...others].slice(0, why === 'leaving' ? LEAVING_ROWS : SEND)
    const n = held?.mind.brain.n ?? 0, due = !why && !!held?.whole && Math.abs(n - held.sent) >= (held.sent === 0 ? FIRST_MODEL : MODEL_EVERY)
    if (!rows.length && !due && (why || this.pulledAt)) return
    const seen = held ? { ...held.seen } : null
    const body = { epoch, since, signals: rows, seen, ...(due ? { model: { version: ware!.MIND_VERSION, answers: n, seen, data: ware!.saveMind(held.mind) } } : {}) }
    this.busy++
    let again: number | undefined
    try {
      const r = await this.world.send<Reply>('learn', body, why === 'leaving' ? LEARN_KEEPALIVE_MAX : false)
      if (this.ended) return
      const news = this.hear(r, now)
      /* The server knows of an erase that this request did not, so it saved nothing. What still counts goes again. */
      if ((r.since ?? null) !== since) { again = news ? 300 : LATER; return }
      this.stored(rows)
      if (due) held.sent = n
      this.pulledAt = this.world.now()
      const all = !held || await this.takeIn(r.signals, held)
      if (r.more || !all || this.waiting.size) { again = this.open ? 3000 : 300; if (!this.open) this.pulledAt = 0 }
      /* This mind was made without a connection. Now that there is one, make it again with everything the server knows. */
      if (held && this.held === held && !held.whole && !this.open) {
        const built = await this.build(ware!, bank!)
        if (built.held.whole && await this.use(built.held, bank!)) {
          this.changed()
          const needPush = Math.abs(built.held.mind.brain.n - built.held.sent) >= (built.held.sent === 0 ? FIRST_MODEL : MODEL_EVERY)
          if (built.caughtUp && !needPush && !this.waiting.size) this.pulledAt = this.world.now()
          else { if (!built.caughtUp) this.pulledAt = 0; again = 300 }
        } else again = LATER
      }
    } catch (e) {
      const status = (e as { status?: number }).status ?? 0
      /* The server did not want the copy of the model. The answers matter more, so send them without it. */
      if (due && (status === 400 || status === 413)) { held.sent = n; again = 300 } else if (status === 0 || status >= 429) again = LATER
    } finally {
      this.busy--
      if (again !== undefined) this.soon(again)
    }
  }
  /** Learns from answers given elsewhere. While one is still open here they wait, because its reading time is still to come. True when all are in. */
  private async takeIn(rows: Iterable<Signal>, held: Held): Promise<boolean> {
    let n = 0, all = true
    for await (const r of this.slowly(rows)) {
      if (this.held !== held) return false
      if (this.open) { this.missed = true; all = false; break }
      if (r.visit === this.visit || r.seq <= (held.seen[r.visit] ?? 0)) continue
      this.absorb(r, held); this.list([r]); n++
    }
    if (n) { this.heard = this.world.now(); this.dirtyForecast(); this.catchUp(held.mind); this.keepSoon(); this.changed() }
    return all
  }
  /** Sends what is left in this browser, before logging out. True when the server has all of it. */
  async finish(): Promise<boolean> {
    this.moveOn(); this.keep()
    const unsent = () => this.waiting.size + this.left().length
    for (let i = 0, n = unsent(); n && i < 25; i++) {
      if (this.busy) { await pause(200); n = unsent(); continue }
      await this.flush('out')
      if (unsent() >= n) break
      n = unsent()
    }
    return !unsent()
  }
  /** Deletes every signal and the model from the server, and empties this browser. Other devices follow when they next connect. */
  async forget(): Promise<void> {
    clearTimeout(this.timer)
    while (this.busy) await pause(50)
    this.busy++
    try {
      const sent = this.world.now(), r = await this.world.send<{ since: string; now?: number }>('forget', {})
      for (const k of this.world.names(this.k.signals)) this.world.set(k, null)
      this.waiting.clear(); this.mine = []; this.recent = []
      this.hear(r, sent)
    } catch (e) { this.soon(LATER); throw e } finally { this.busy-- }
  }
  /** This page is in use. */
  begin() { this.ended = false }
  /** The learner signed out or left. From here on nothing is sent or saved. Nothing is kept of someone who logged out on purpose. */
  end(keep: boolean) {
    this.moveOn()
    if (keep) this.keep(); else this.world.set(this.k.signals + this.visit, null)
    this.ended = true
    this.pendingLearn = undefined
    clearTimeout(this.timer); clearTimeout(this.keeper)
  }
}

/** While a screen shows live numbers, looks for answers from the learner's other devices. Stops when nothing has happened for ten minutes. */
const WATCH = 15_000, POLL_TICK = 5_000, QUIET = 10 * 60_000
export const useLiveFollow = (core: Core, on: boolean) => useEffect(() => {
  if (!on) return
  let touched = Date.now()
  const touch = () => { if (Date.now() - touched > QUIET) core.pull(0); touched = Date.now() }
  const t = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - Math.max(touched, core.heard) < QUIET) core.pull(WATCH) }, POLL_TICK)
  addEventListener('pointerdown', touch); addEventListener('keydown', touch); addEventListener('scroll', touch, { passive: true })
  return () => { clearInterval(t); removeEventListener('pointerdown', touch); removeEventListener('keydown', touch); removeEventListener('scroll', touch) }
}, [core, on])

/** Keeps the topic pages in step with what is answered on a drive. */
export const factMark = (s: State, f: Fact, q: Question, ok: boolean, today: string): State => {
  const old = s.bank?.[f.id]
  return { ...s, activeDates: touch(s, today), bank: { ...s.bank, [f.id]: { n: (old?.n ?? 0) + 1, r: (old?.r ?? 0) + (ok ? 1 : 0), ok, on: today, q: q.id } } }
}

/** The instructor for the signed-in learner. */
export const useInstructor = (user: Account, state: State, today: string, bank?: Loaded): Instructor & { core: Core } => {
  const [tick, bump] = useReducer((n: number) => n + 1, 0)
  const era = eraOf(state), test = useMemo(() => testTime(state, today), [state.testDate, today]) // eslint-disable-line
  const paused = state.signals === 'off'
  const [core] = useState(() => {
    const c = new Core(user.id, bump)
    c.setContext(era, test, paused)
    return c
  })
  useEffect(() => core.setContext(era, test, paused), [core, era, test, paused])
  useEffect(() => {
    core.begin()
    core.warm()
    let leftAt = 0
    const leave = () => {
      const now = Date.now()
      if (now - leftAt < 500) return
      leftAt = now
      core.hide(); core.keep(); void core.flush('leaving')
    }
    const seen = () => { if (document.visibilityState === 'hidden') leave(); else { core.show(); core.pull() } }
    const online = () => core.pull(0)
    const other = (e: StorageEvent) => { if (e.key?.startsWith(keys(user.id).signals) && e.newValue) core.adopt() }
    document.addEventListener('visibilitychange', seen); addEventListener('pagehide', leave); addEventListener('online', online); addEventListener('storage', other)
    return () => { document.removeEventListener('visibilitychange', seen); removeEventListener('pagehide', leave); removeEventListener('online', online); removeEventListener('storage', other); core.end(read(keys(user.id).state) !== null) }
  }, [core, user.id])
  useEffect(() => { if (bank) void core.start(bank) }, [core, bank])
  return {
    mind: core.mind, tick, error: core.error, recent: core.recent, test: core.test, paused, core,
    get forecast() { return core.forecast },
  }
}

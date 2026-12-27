import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { setDb } from '../server/db'
import { cleanSignal, cleanSignals } from '../server/signals'
import type { Signal } from '../src/lib/signals'
import { Browser, PASS, db, ev, join } from './api-helpers'

const MINUTE = 60_000
/** A full row, the way the app sends it. */
const signal = (visit: string, seq: number, x: Partial<Signal> = {}): Signal => ({
  visit, seq, edit: 0, epoch: 0, at: new Date(Date.now() - 3_600_000 + seq * 1000).toISOString(), about: 'signal-5', q: 'signal-5.1', kind: 'mc', topic: 'passing', where: 'drive',
  ok: true, given: 'Five seconds', chars: 120, hard: false, taught: true, shown: 75, card: ['a-bac', 'a-open', 'y-ped'], guessed: false, ms: 4200, first: 900, switches: 1, looks: 2, away: 0, idle: 1500, scrolls: 0, input: 'touch',
  dwell: 3100, replays: 0, handbook: 1, screen: 'phone', hour: 19.25, weekday: 2, pos: 3, gap: 86400, p: 0.62, pMemory: 0.55, pSkill: 0.7, pRegression: 0.6, pNetwork: 0.65,
  before: 0.41, known: 0.8, after: 0.92, pace: -0.53, gain: 0.021, move: 'refresh', trial: false, reward: -0.25, values: [0.5, 1.25, -0.75, 0, 0, 0, 0, 0], trace: [[900, 'press 1'], [4200, 'press 2']], ...x,
})
const model = (answers: number, x = {}) => ({ version: 'm1', answers, seen: {}, data: { answers }, ...x })
const count = async (id: string) => (await db.query<{ n: number }>('select count(*)::int as n from answer_signals where user_id = $1', [id])).rows[0].n
const second = async (username: string) => { const b = new Browser(); expect((await b.post('login', { username, password: PASS })).status).toBe(200); return b }
type Reply = { signals: Signal[]; more: boolean; since: string | null; now: number }
const now = expect.any(Number)

describe('cleaning a signal', () => {
  const visit = randomUUID()
  it('keeps every field of a good row', () => {
    const s = signal(visit, 7)
    const row = cleanSignal(s)!
    expect(Object.keys(row)).toHaveLength(Object.keys(s).length)
    expect(row).toMatchObject({ visit, seq: 7, place: 'drive', first_ms: 900, gap_s: 86400, p_memory: 0.55, known_given: 0.8, move_values: s.values, trace: s.trace })
  })
  it('drops rows without the parts that make them an answer', () => {
    for (const bad of [{ visit: 'x' }, { visit: undefined }, { seq: 0 }, { seq: 1.5 }, { seq: '1' }, { seq: 3e9 }, { about: '' }, { about: 'a b' }, { q: undefined }, { q: 'x'.repeat(61) }, { kind: '<b>' }, { ok: 'yes' }, { ok: undefined }])
      expect(cleanSignal({ ...signal(visit, 1), ...bad }), JSON.stringify(bad)).toBeNull()
    for (const bad of [null, 1, 'x', [], undefined]) expect(cleanSignal(bad)).toBeNull()
  })
  it('drops unknown fields, wrong types and nonsense, and keeps the rest', () => {
    const now = Date.parse('2026-12-22T20:00:00Z')
    const row = cleanSignal({
      ...signal(visit, 1), at: '2099-01-01T00:00:00Z', hour: 'noon', weekday: undefined, given: `a\u0000b${'\ud83d'}${'c'.repeat(999)}`, chars: 1e12, ms: -5, first: NaN, looks: Infinity, p: 7, pMemory: '0.5', pace: -1e9, input: 'nose', screen: 'fridge',
      move: 'DROP TABLE', card: ['a-bac', 'a b'], values: [1, 'x'], trace: [[1, 'ok'], ['1', 'no'], [2], 'no', [3, 'x'.repeat(99)]], topic: 5, where: undefined, isAdmin: true, __proto__: { pos: 9 },
    }, now)!
    expect(row).toMatchObject({ at: '2026-12-22T20:00:00.000Z', hour: 20, weekday: 2, chars: 10_000, ms: 0, p: 1, pace: -100, topic: '', place: '', trace: [[1, 'ok'], [3, 'x'.repeat(24)]] })
    expect((row.given as string).slice(0, 4)).toBe('abcc')
    expect((row.given as string).length).toBeLessThanOrEqual(300)
    for (const gone of ['card_rules', 'first_ms', 'looks', 'p_memory', 'input', 'screen', 'move', 'move_values', 'isAdmin']) expect(row).not.toHaveProperty(gone)
    expect(cleanSignal({ ...signal(visit, 1), trace: Array.from({ length: 99 }, (_, i) => [i, 'x']) })!.trace).toHaveLength(40)
    expect(cleanSignal({ ...signal(visit, 1), values: Array(13).fill(0) })).not.toHaveProperty('move_values')
  })
  it('takes at most one version of each answer from a batch, the later one', () => {
    const rows = cleanSignals([signal(visit, 1), signal(visit, 2, { edit: 1 }), signal(visit.toUpperCase(), 1, { guessed: true }), signal(visit, 2)], 100)
    expect(rows.map((r) => [r.seq, r.guessed])).toEqual([[1, true], [2, false]])
    expect(cleanSignals(Array.from({ length: 150 }, (_, i) => signal(visit, i + 1)), 100)).toHaveLength(100)
    expect(cleanSignals('nope', 100)).toEqual([])
  })
})

describe('storing signals', () => {
  it('keeps every field, and gives it back to another browser exactly as it was', async () => {
    const { b, username } = await join()
    const visit = randomUUID()
    const full = signal(visit, 1)
    const bare = { visit, seq: 2, epoch: 0, at: full.at, about: 's-stop', q: 's-stop-h1', kind: 'mc', topic: 'rules', where: 'test', ok: false, given: '', chars: 80, hard: true, taught: false, guessed: false, hour: 8, weekday: 1, pos: 1 }
    const first = await b.post('learn', { epoch: 0, signals: [full, bare], seen: { [visit]: 2 } })
    expect(first.status, first.text).toBe(200)
    expect(first.json).toEqual({ signals: [], more: false, since: null, now })
    expect(Math.abs(first.json.now - Date.now())).toBeLessThan(MINUTE)
    const other = await second(username)
    expect((await other.post('learn', { epoch: 0, signals: [], seen: {} })).json.signals).toEqual([full, { ...bare, edit: 0 }])
  })
  it('saves an answer once however often it is sent, and only a later version replaces it', async () => {
    const { b, id, username } = await join()
    const visit = randomUUID()
    const { dwell: _, ...early } = signal(visit, 1)
    for (let i = 0; i < 3; i++) await b.post('learn', { epoch: 0, signals: [early, early], seen: {} })
    expect(await count(id)).toBe(1)
    await b.post('learn', { epoch: 0, signals: [{ ...early, edit: 1, dwell: 8000, guessed: true }], seen: { [visit]: 1 } })
    /* A request from before that was slow to arrive. */
    await b.post('learn', { epoch: 0, signals: [early], seen: { [visit]: 1 } })
    expect(await count(id)).toBe(1)
    expect((await (await second(username)).post('learn', { epoch: 0, signals: [], seen: {} })).json.signals).toMatchObject([{ dwell: 8000, guessed: true }])
  })
  it('hands over what the browser does not know, also when it sent that itself, and nothing when it cannot use it yet', async () => {
    const { b } = await join()
    /* The second row was left behind by a visit that was closed too early. */
    const [mine, closed] = [randomUUID(), randomUUID()]
    const r: Reply = (await b.post('learn', { epoch: 0, signals: [signal(mine, 1), signal(closed, 1)], seen: { [mine]: 1 } })).json
    expect(r.signals.map((s) => [s.visit, s.seq])).toEqual([[closed, 1]])
    expect((await b.post('learn', { epoch: 0, signals: [signal(mine, 2)], seen: null })).json).toEqual({ signals: [], more: false, since: null, now })
  })
  it('lets two browsers catch up with each other in one trip each', async () => {
    const { b, username } = await join()
    const other = await second(username)
    const [A, B] = [randomUUID(), randomUUID()]
    await b.post('learn', { epoch: 0, signals: [signal(A, 1), signal(A, 2)], seen: { [A]: 2 } })
    const r: Reply = (await other.post('learn', { epoch: 0, signals: [signal(B, 1)], seen: { [B]: 1 } })).json
    expect(r.signals.map((s) => [s.visit, s.seq])).toEqual([[A, 1], [A, 2]])
    const back: Reply = (await b.post('learn', { epoch: 0, signals: [signal(A, 3)], seen: { [A]: 3 } })).json
    expect(back.signals.map((s) => [s.visit, s.seq])).toEqual([[B, 1]])
    expect((await b.post('learn', { epoch: 0, signals: [], seen: { [A]: 3, [B]: 1 } })).json.signals).toEqual([])
  })
  it('hands over a long history in order and in parts, without gaps or repeats, even when a clock jumped back', async () => {
    const { b, username } = await join()
    const [A, B] = [randomUUID(), randomUUID()]
    const start = Date.now() - 60 * MINUTE
    const at = (ms: number) => new Date(start + ms).toISOString()
    /* From number 200 on, this browser's clock is 30 minutes behind. */
    const rows = [
      ...Array.from({ length: 400 }, (_, i) => signal(A, i + 1, { at: at(i * 1000 - (i >= 200 ? 30 * MINUTE : 0)) })),
      ...Array.from({ length: 250 }, (_, i) => signal(B, i + 1, { at: at(i * 1500 + 500) })),
    ]
    for (let i = 0; i < rows.length; i += 100) await b.post('learn', { epoch: 0, signals: rows.slice(i, i + 100), seen: { [A]: 400, [B]: 250 } })
    const other = await second(username)
    const seen: Record<string, number> = {}
    const got: string[] = []
    const sizes: number[] = []
    for (let more = true; more && sizes.length < 9;) {
      const r: Reply = (await other.post('learn', { epoch: 0, signals: [], seen })).json
      sizes.push(r.signals.length)
      for (const s of r.signals) { expect(s.seq).toBe((seen[s.visit] ?? 0) + 1); seen[s.visit] = s.seq; got.push(`${s.visit} ${s.seq}`) }
      more = r.more
    }
    expect(sizes).toEqual([300, 300, 50])
    expect(new Set(got).size).toBe(650)
  }, 60_000)
  it('keeps answers from before and after "Start over" apart', async () => {
    const { b, id, username } = await join()
    const visit = randomUUID()
    await b.post('learn', { epoch: 0, signals: [signal(visit, 1)], seen: {}, model: model(1) })
    await b.post('learn', { epoch: 1, signals: [signal(visit, 2, { epoch: 1 })], seen: {}, model: model(0) })
    const other = await second(username)
    expect((await other.post('learn', { epoch: 1, signals: [], seen: {} })).json.signals.map((s: Signal) => s.seq)).toEqual([2])
    expect((await other.get('learn?epoch=1')).json.model).toMatchObject({ answers: 0 })
    expect((await other.get('learn?epoch=0')).json.model).toBeNull()
    expect(await count(id)).toBe(2)
  })
  it('stops adding rows after 5,000 in a day, without an error', async () => {
    const { b, id } = await join()
    const visit = randomUUID()
    await db.query(`insert into answer_signals (user_id, visit, seq, epoch, at, about, q, kind, topic, place, chars, hard, taught, ok, given, guessed, hour, weekday, pos)
      select $1, $2, n, 0, now(), 'x', 'x', 'mc', '', '', 0, false, false, true, '', false, 0, 0, 1 from generate_series(1, 4999) n`, [id, visit])
    expect((await b.post('learn', { epoch: 0, signals: [signal(visit, 5000)], seen: { [visit]: 5000 } })).status).toBe(200)
    expect((await b.post('learn', { epoch: 0, signals: [signal(visit, 5001)], seen: { [visit]: 5001 } })).status).toBe(200)
    expect(await count(id)).toBe(5000)
    await db.query(`update answer_signals set received_at = now() - interval '2 days' where user_id = $1`, [id])
    await b.post('learn', { epoch: 0, signals: [signal(visit, 5002)], seen: { [visit]: 5002 } })
    expect(await count(id)).toBe(5001)
  })
})

describe('storing the models', () => {
  it('gives a new browser the latest models, whatever they contain', async () => {
    const { b, username } = await join()
    const visit = randomUUID()
    const data = { w: 'AAAA', nested: [1, { x: null }], text: `zero \u0000 half \ud83d whole 🚗 slash \\u0000 \\ud83d` }
    expect((await b.get('learn?epoch=0')).json).toEqual({ model: null, since: null, now })
    const r = await b.post('learn', { epoch: 0, signals: [], seen: {}, model: { version: 'abc.1', answers: 12, seen: { [visit]: 12, junk: 5 }, data } })
    expect(r.status, r.text).toBe(200)
    const got = (await (await second(username)).get('learn?epoch=0')).json.model
    expect(got).toEqual({ version: 'abc.1', answers: 12, seen: { [visit]: 12 }, data: { ...data, text: 'zero  half  whole 🚗 slash \\u0000 \\ud83d' }, at: expect.any(String) })
    expect(Date.now() - Date.parse(got.at)).toBeLessThan(MINUTE)
  })
  it('gives a new browser the latest 60 answers, newest first', async () => {
    const { b, username } = await join()
    const visit = randomUUID()
    await b.post('learn', { epoch: 0, signals: Array.from({ length: 70 }, (_, i) => signal(visit, i + 1)), seen: { [visit]: 70 } })
    await b.post('learn', { epoch: 1, signals: [signal(visit, 71, { epoch: 1 })], seen: { [visit]: 71 } })
    const other = await second(username), ask = async (epoch: number): Promise<Signal[]> => (await other.get(`learn?epoch=${epoch}&old=1`)).json.recent
    const got = await ask(0)
    expect(got.map((s) => s.seq)).toEqual(Array.from({ length: 60 }, (_, i) => 70 - i))
    expect(got[0]).toEqual({ ...signal(visit, 70), at: got[0].at })
    expect((await ask(1)).map((s) => s.seq)).toEqual([71])
    expect((await other.get('learn?epoch=0')).json.recent).toBeUndefined()
  })
  it('never lets models that learned from fewer answers replace better ones', async () => {
    const { b } = await join()
    const save = (epoch: number, answers: number) => b.post('learn', { epoch, signals: [], seen: {}, model: model(answers) })
    const now = async (epoch: number) => (await b.get(`learn?epoch=${epoch}`)).json.model?.data
    await save(0, 40); await save(0, 39)
    expect(await now(0)).toEqual({ answers: 40 })
    await save(0, 40); await save(0, 41)
    expect(await now(0)).toEqual({ answers: 41 })
    await save(1, 2)
    expect(await now(1)).toEqual({ answers: 2 })
    await save(0, 900)
    expect(await now(1)).toEqual({ answers: 2 })
    expect(await now(0)).toBeUndefined()
  })
  it('refuses broken and oversized models, and says so', async () => {
    const { b, id } = await join()
    const send = (m: unknown, signals: unknown[] = []) => b.post('learn', { epoch: 0, signals, seen: {}, model: m })
    for (const m of ['x', [], {}, model(-1), model(1.5), model(1, { version: '' }), model(1, { version: 'a b' }), model(1, { data: null })]) expect((await send(m)).status, JSON.stringify(m)).toBe(400)
    expect((await send(model(1, { data: 'x'.repeat(220_001) }))).status).toBe(413)
    expect((await send(model(1, { data: 'x'.repeat(219_000) }))).status).toBe(200)
    expect(await count(id)).toBe(0)
  })
  it('has room for the largest batch next to the largest models', async () => {
    const { b, id } = await join()
    const visit = randomUUID()
    const long = { given: 'W'.repeat(300), q: 'q'.repeat(60), about: 'a'.repeat(60), trace: Array.from({ length: 40 }, (_, i) => [10_000_000 + i, 'x'.repeat(24)] as [number, string]), p: 0.1234567890123, values: Array(12).fill(-0.1234567890123) }
    const r = await b.post('learn', { epoch: 0, signals: Array.from({ length: 100 }, (_, i) => signal(visit, i + 1, long)), seen: {}, model: model(100, { data: 'x'.repeat(219_000) }) })
    expect(r.status, r.text).toBe(200)
    expect(await count(id)).toBe(100)
    expect((await b.post('learn', { epoch: 0, signals: [], seen: {}, x: 'y'.repeat(600_000) })).status).toBe(413)
  })
})

describe('answers from before there were signals', () => {
  const old = (b: Browser) => b.get('learn?epoch=0&old=1').then((r) => r.json.old as { q: string; at: string }[])
  const answered = (q: string, minutesAgo: number, x = {}) => ev('answer', { q, rule: q.replace(/-\d+$/, ''), ok: true, given: 'secret pick', where: 'study', ms: 3000, ...x }, new Date(Date.now() - minutesAgo * MINUTE).toISOString())
  it('come back oldest first, without those that were measured, and leave out what the models do not need', async () => {
    const { b } = await join()
    await b.post('sync', { events: [answered('s-yield-1', 20), answered('s-stop-1', 30, { ok: false }), ev('screen', { name: 'home' }), ev('answer', { rule: 'x' })] })
    expect((await b.get('learn?epoch=0')).json).not.toHaveProperty('old')
    expect(await old(b)).toEqual([
      { at: expect.any(String), q: 's-stop-1', rule: 's-stop', ok: false, ms: 3000, where: 'study' },
      { at: expect.any(String), q: 's-yield-1', rule: 's-yield', ok: true, ms: 3000, where: 'study' },
    ])
    /* From here on, every answer is logged and measured. The log says so, because it can arrive first. */
    await b.post('sync', { events: [answered('s-red-1', 5, { signal: true })] })
    expect((await old(b)).map((x) => x.q)).toEqual(['s-stop-1', 's-yield-1'])
    /* An old version of the app that is still open somewhere only knows the log. */
    await b.post('learn', { epoch: 0, signals: [signal(randomUUID(), 1)], seen: {} })
    await b.post('sync', { events: [answered('s-green-1', 1)] })
    expect((await old(b)).map((x) => x.q)).toEqual(['s-stop-1', 's-yield-1', 's-green-1'])
    expect((await b.get('download')).text).not.toContain('signal')
  })
  it('leave out everything from before "Start over"', async () => {
    const { b } = await join()
    await b.post('sync', { events: [answered('s-stop-1', 30), ev('progress_reset', {}, new Date(Date.now() - 25 * MINUTE).toISOString()), answered('s-yield-1', 20)] })
    expect((await old(b)).map((x) => x.q)).toEqual(['s-yield-1'])
  })
  it('stop at the latest 3,000', async () => {
    const { b, id } = await join()
    await db.query(`insert into events (user_id, at, type, data) select $1, now() - interval '1 day' + make_interval(secs => n), 'answer', jsonb_build_object('q', 'q-' || n, 'ok', true) from generate_series(1, 3100) n`, [id])
    const rows = await old(b)
    expect([rows.length, rows[0].q, rows[2999].q]).toEqual([3000, 'q-101', 'q-3100'])
  })
})

describe('erasing', () => {
  it('removes the signals and the models, and old answers are not used again', async () => {
    const { b, id } = await join()
    const visit = randomUUID()
    await b.post('sync', { events: [ev('answer', { q: 's-stop-1', rule: 's-stop', ok: true }, new Date(Date.now() - MINUTE).toISOString())] })
    await b.post('learn', { epoch: 0, signals: [signal(visit, 1)], seen: {}, model: model(1) })
    const gone = (await b.post('forget')).json
    expect(gone).toEqual({ ok: true, since: expect.stringMatching(/Z$/), now })
    expect(await count(id)).toBe(0)
    expect((await b.get('learn?epoch=0&old=1')).json).toEqual({ model: null, since: gone.since, now, old: [], recent: [] })
    expect((await db.query('select data, seen from learner_models where user_id = $1', [id])).rows).toEqual([{ data: null, seen: {} }])
    const log = (await b.get('activity')).json.events
    expect(log[0].type).toBe('signals_erased')
    expect(log.some((e: { type: string }) => e.type === 'answer')).toBe(true)
    /* Learning goes on from here. */
    await b.post('learn', { epoch: 0, since: gone.since, signals: [signal(visit, 2)], seen: {}, model: model(1) })
    expect(await count(id)).toBe(1)
    expect((await b.get('learn?epoch=0')).json.model).toMatchObject({ answers: 1 })
  })
  it('does not let another browser bring erased answers back', async () => {
    const { b, id, username } = await join()
    const other = await second(username)
    const [A, B] = [randomUUID(), randomUUID()]
    await other.post('learn', { epoch: 0, signals: [signal(B, 1)], seen: {}, model: model(1) })
    const { since } = (await b.post('forget')).json
    await b.post('learn', { epoch: 0, since, signals: [signal(A, 1)], seen: {} })
    /* The other one was offline and does not know yet. */
    const r = await other.post('learn', { epoch: 0, signals: [signal(B, 1), signal(B, 2)], seen: { [B]: 2 }, model: model(500) })
    expect(r.json).toMatchObject({ since, signals: [{ visit: A, seq: 1 }] })
    expect(await count(id)).toBe(1)
    expect((await b.get('learn?epoch=0')).json.model).toBeNull()
    await other.post('learn', { epoch: 0, since, signals: [signal(B, 3)], seen: { [B]: 3 }, model: model(2) })
    expect(await count(id)).toBe(2)
    expect((await b.get('learn?epoch=0')).json.model).toMatchObject({ answers: 2 })
  })
  it('takes along answers that are being saved at that moment, and keeps out those that come after', async () => {
    const { b, id } = await join()
    await b.post('learn', { epoch: 0, signals: [], seen: {} })
    for (let round = 0, since: string | null = null; round < 6; round++) {
      const visit = randomUUID()
      const send = (n: number) => b.post('learn', { epoch: 0, since, signals: [signal(visit, n)], seen: {}, model: model(n) })
      const all = await Promise.all([send(1), send(2), b.post('forget'), send(3), send(4)])
      for (const r of all) expect(r.status, r.text).toBe(200)
      /* Whatever came first: nothing from before the erase is left. */
      expect(await count(id)).toBe(0)
      expect((await b.get('learn?epoch=0')).json.model).toBeNull()
      since = all[2].json.since
    }
  })
  it('is only for our own server to log', async () => {
    const { b } = await join()
    await b.post('sync', { events: [ev('signals_erased'), ev('signals_off'), ev('signals_on'), ev('drive_started'), ev('drive_finished', { right: 8, total: 10 })] })
    expect((await b.get('activity')).json.events.map((e: { type: string }) => e.type).sort()).toEqual(['drive_finished', 'drive_started', 'signals_off', 'signals_on', 'signed_up'])
    expect((await b.get('activity?show=practice')).json.events.map((e: { type: string }) => e.type).sort()).toEqual(['drive_finished', 'drive_started'])
  })
})

describe('whose data it is', () => {
  it('needs a login, and only accepts changes from our own pages', async () => {
    const out = new Browser()
    for (const r of [await out.post('learn', { epoch: 0, signals: [] }), await out.get('learn?epoch=0'), await out.post('forget'), await out.get('signals')]) expect(r.status).toBe(401)
    const { b, id } = await join()
    await b.post('learn', { epoch: 0, signals: [signal(randomUUID(), 1)], seen: {} })
    expect((await b.post('forget', {}, { origin: 'https://evil.test' })).status).toBe(403)
    expect((await b.get('forget')).status).toBe(405)
    expect(await count(id)).toBe(1)
  })
  it('does nothing for a page that is still open from before someone else logged in', async () => {
    const ana = await join(), ben = await join()
    const visit = randomUUID(), asAna = { 'x-user': ana.id }
    await ben.b.post('learn', { epoch: 0, signals: [signal(visit, 1)], seen: {} }, { 'x-user': ben.id })
    /* The cookie is Ben's now, but Ana's page says whose it is. */
    for (const r of [await ben.b.post('learn', { epoch: 0, signals: [signal(visit, 2)], seen: {} }, asAna), await ben.b.post('forget', {}, asAna), await ben.b.post('sync', { events: [ev('screen', { name: 'home' })] }, asAna), await ben.b.send('GET', 'me', undefined, asAna), await ben.b.send('GET', 'learn?epoch=0&old=1', undefined, asAna)]) {
      expect(r.status).toBe(401)
      expect(r.json).toMatchObject({ code: 'other_user' })
      expect(r.set).toBeNull()
    }
    expect((await ben.b.post('logout', {}, asAna)).status).toBe(200)
    /* Ben stays logged in and keeps everything. */
    expect((await ben.b.get('me')).json.user.id).toBe(ben.id)
    expect(await count(ben.id)).toBe(1)
    expect((await ben.b.get('activity')).json.events.map((e: { type: string }) => e.type)).toEqual(['signed_up'])
  })
  it('never shows, changes or erases rows of other people, even with the same browser and numbers', async () => {
    const a = await join(); const c = await join()
    const visit = randomUUID()
    await a.b.post('sync', { events: [ev('answer', { q: 'private-1', ok: true }, new Date(Date.now() - 90 * MINUTE).toISOString())] })
    await a.b.post('learn', { epoch: 0, signals: [signal(visit, 1, { given: 'private' })], seen: {}, model: model(1, { data: 'private' }) })
    await c.b.post('learn', { epoch: 0, signals: [signal(visit, 1, { given: 'mine' })], seen: {}, model: model(5) })
    const seen = [await c.b.post('learn', { epoch: 0, signals: [], seen: {} }), await c.b.get('learn?epoch=0&old=1'), await c.b.get('signals')].map((r) => r.text).join()
    expect(seen).toContain('mine')
    expect(seen).not.toContain('private')
    await c.b.post('forget')
    expect(await count(a.id)).toBe(1)
    expect((await a.b.post('learn', { epoch: 0, signals: [], seen: {} })).json.signals).toMatchObject([{ given: 'private' }])
    expect((await a.b.get('learn?epoch=0')).json).toMatchObject({ model: { data: 'private' }, since: null })
  })
  it('goes away with the account', async () => {
    const { b, id } = await join()
    await b.post('learn', { epoch: 0, signals: [signal(randomUUID(), 1)], seen: {}, model: model(1) })
    expect((await b.post('delete', { password: PASS })).status).toBe(200)
    for (const t of ['answer_signals', 'learner_models']) expect((await db.query(`select 1 from ${t} where user_id = $1`, [id])).rows).toEqual([])
  })
  it('survives rubbish in every part of the request', async () => {
    const { b, id } = await join()
    for (const x of [null, 5, 'x', [], [null, 1, 'x', [], {}], { a: 1 }]) {
      const r = await b.post('learn', { epoch: x, signals: x, seen: x, since: x })
      expect(r.status, JSON.stringify(x)).toBe(200)
      expect(r.json).toEqual({ signals: [], more: false, since: null, now })
    }
    const sql = `x'); drop table users; --`
    expect((await b.post('learn', { epoch: sql, signals: [signal(randomUUID(), 1, { given: sql })], seen: { [sql]: 1, [randomUUID()]: 'x' } })).status).toBe(200)
    expect((await b.get(`learn?epoch=${encodeURIComponent(sql)}&old=1`)).status).toBe(200)
    expect(await count(id)).toBe(1)
  })
})

describe('the spreadsheet', () => {
  it('has every row and column, keeps real numbers, and cannot run formulas', async () => {
    const { b, id } = await join()
    const visit = randomUUID()
    const start = Date.now() - 60 * MINUTE
    await b.post('learn', { epoch: 0, signals: [signal(visit, 1, { given: '=HYPERLINK("http://x")', at: new Date(start).toISOString() })], seen: {} })
    await db.query(`insert into answer_signals (user_id, visit, seq, epoch, at, about, q, kind, topic, place, chars, hard, taught, ok, given, guessed, hour, weekday, pos)
      select $1, $2, n, 0, date_trunc('milliseconds', now()) + interval '456 microseconds', 'x', 'x', 'mc', '', '', 0, false, false, true, 'one, "two"', false, 0, 0, 1 from generate_series(2, 2200) n`, [id, visit])
    const r = await b.get('signals')
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toContain('text/csv')
    expect(r.headers.get('content-disposition')).toContain('permit-signals.csv')
    const lines = r.text.trimEnd().split('\r\n')
    expect(lines).toHaveLength(2201)
    const cols = lines[0].split(',')
    const table = (await db.query<{ column_name: string }>(`select column_name from information_schema.columns where table_name = 'answer_signals'`)).rows.map((x) => x.column_name)
    expect(new Set(cols)).toEqual(new Set(table.filter((c) => c !== 'user_id')))
    expect(lines[1]).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(lines[1]).toContain(',-0.53,0.021,refresh,false,-0.25,')
    expect(lines[2]).toContain('"one, ""two"""')
    expect(new Set(lines.slice(1).map((l) => l.split(',')[2])).size).toBe(2200)
  })
  it('is just the header for someone new', async () => {
    const { b } = await join()
    expect((await b.get('signals')).text).toMatch(/^at,visit,[\w,]+,received_at\r\n$/)
  })
})

describe('fast learn bootstrap (version skip and catchup)', () => {
  it('skips scanning legacy events when version matches the saved model, and scans when mismatched', async () => {
    const { b } = await join()
    const visit = randomUUID()
    const oldAt = new Date(Date.now() - 30 * MINUTE).toISOString()
    await b.post('sync', { events: [ev('answer', { q: 's-stop-1', rule: 's-stop', ok: true, where: 'study', ms: 2000 }, oldAt)] })
    await b.post('learn', { epoch: 0, signals: [signal(visit, 1)], seen: { [visit]: 1 }, model: model(1, { version: '3-45.34.24.43-abc', seen: { [visit]: 1 } }) })

    let scannedEvents = 0
    setDb({
      query: <T,>(sql: string, params?: unknown[]) => {
        if (sql.includes('from events e')) scannedEvents++
        return db.query<T>(sql, params)
      },
    })
    try {
      const hit = await b.get('learn?epoch=0&old=1&version=3-45.34.24.43-abc')
      expect(hit.status).toBe(200)
      expect(hit.json.model).toMatchObject({ version: '3-45.34.24.43-abc', answers: 1 })
      expect(hit.json.old).toEqual([])
      expect(hit.json.recent).toHaveLength(1)
      expect(hit.json).not.toHaveProperty('delta')
      expect(scannedEvents).toBe(0)

      const miss = await b.get('learn?epoch=0&old=1&version=other-version')
      expect(miss.status).toBe(200)
      expect(miss.json.old).toMatchObject([{ q: 's-stop-1', ok: true }])
      expect(scannedEvents).toBe(1)
    } finally { setDb(db) }
  })

  it('returns un-snapshotted catch-up signals in delta/more when catchup=1 is passed', async () => {
    const { b, username } = await join()
    const [A, B] = [randomUUID(), randomUUID()]
    const base = Date.now() - 40 * MINUTE
    await b.post('learn', {
      epoch: 0,
      signals: [
        signal(A, 1, { at: new Date(base).toISOString() }),
        signal(A, 2, { at: new Date(base + MINUTE).toISOString() }),
      ],
      seen: { [A]: 2 },
      model: model(2, { version: 'v-cur', seen: { [A]: 2 } }),
    })
    await b.post('learn', {
      epoch: 0,
      signals: [
        signal(A, 3, { at: new Date(base + 2 * MINUTE).toISOString() }),
        signal(B, 1, { at: new Date(base + 3 * MINUTE).toISOString() }),
      ],
      seen: { [A]: 3, [B]: 1 },
    })

    const other = await second(username)
    const fast = (await other.get('learn?epoch=0&old=1&version=v-cur&catchup=1')).json
    expect(fast.model).toMatchObject({ version: 'v-cur', answers: 2, seen: { [A]: 2 } })
    expect(fast.old).toEqual([])
    expect(fast.more).toBe(false)
    expect(fast.delta.map((s: Signal) => [s.visit, s.seq])).toEqual([[A, 3], [B, 1]])
    expect(fast.recent).toHaveLength(4)

    /* When version mismatches, client rebuilds from scratch so catchup starts from empty seen. */
    const rebuild = (await other.get('learn?epoch=0&old=1&version=v-new&catchup=1')).json
    expect(rebuild.delta.map((s: Signal) => [s.visit, s.seq])).toEqual([[A, 1], [A, 2], [A, 3], [B, 1]])
    expect(rebuild.more).toBe(false)
  })

  it('caps catchup delta at 300 rows and sets more=true when more signals exist', async () => {
    const { b, id } = await join()
    const visit = randomUUID()
    await db.query(
      `insert into answer_signals (user_id, visit, seq, epoch, at, about, q, kind, topic, place, chars, hard, taught, ok, given, guessed, hour, weekday, pos)
       select $1, $2, n, 0, now() - interval '1 hour' + make_interval(secs => n), 's-stop', 's-stop-1', 'mc', 'signs', 'drive', 50, false, false, true, 'Stop', false, 10, 1, 1
       from generate_series(1, 305) n`, [id, visit])
    const r = (await b.get('learn?epoch=0&catchup=1')).json
    expect(r.delta).toHaveLength(300)
    expect(r.delta[0].seq).toBe(1)
    expect(r.delta[299].seq).toBe(300)
    expect(r.more).toBe(true)
    expect(r).not.toHaveProperty('old')
    expect(r).not.toHaveProperty('recent')
  })
})

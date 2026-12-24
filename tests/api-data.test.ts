import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { setDb } from '../server/db'
import { cleanEvent } from '../server/events'
import { freshState } from '../src/lib/engine'
import { Browser, PASS, db, ev, join } from './api-helpers'

describe('progress', () => {
  it('starts an account with the progress already on the device', async () => {
    const state = { ...freshState(), reason: 'Día uno 🚗' }
    const { b } = await join(undefined, { state })
    expect((await b.get('me')).json).toMatchObject({ state, rev: 1 })
  })
  it('saves progress, and hands back newer progress instead of overwriting it', async () => {
    const { b, username } = await join()
    const other = new Browser()
    await other.post('login', { username, password: PASS })
    expect((await b.post('sync', { rev: 0, state: { ...freshState(), reason: 'A' } })).json).toEqual({ rev: 1 })
    const late = await other.post('sync', { rev: 0, state: { ...freshState(), reason: 'B' } })
    expect(late.status).toBe(409)
    expect(late.json).toMatchObject({ rev: 1, state: { reason: 'A' } })
    expect((await other.post('sync', { rev: 1, state: { ...freshState(), reason: 'B' } })).json).toEqual({ rev: 2 })
  })
  it('saves progress that holds characters the database cannot keep', async () => {
    const { b } = await join()
    expect((await b.post('sync', { rev: 0, state: { ...freshState(), reason: `a\u0000b half \ud83d whole 🚗 typed \\u0000 \\ud83d` } })).json).toEqual({ rev: 1 })
    expect((await b.get('me')).json.state.reason).toBe('ab half  whole 🚗 typed \\u0000 \\ud83d')
  })
  it('returns 409 instead of overwriting when rev is missing or invalid', async () => {
    const { b } = await join()
    const state = { ...freshState(), reason: 'Bad rev' }
    for (const rev of [undefined, null, '0', -1, 1.5, 'abc']) {
      const r = await b.post('sync', { ...(rev === undefined ? {} : { rev }), state })
      expect(r.status, String(rev)).toBe(409)
      expect(r.json).toMatchObject({ rev: 0, state: null, code: 'newer' })
    }
    expect((await b.post('sync', { rev: 0, state })).json).toEqual({ rev: 1 })
  })
  it('returns 401 instead of 500 when the account is deleted during a sync conflict', async () => {
    const { b, id } = await join()
    setDb({
      query: async <T,>(sql: string, params?: unknown[]) => {
        if (sql.startsWith('update users set state =')) await db.query('delete from users where id = $1', [id])
        return db.query<T>(sql, params)
      },
    })
    try {
      const r = await b.post('sync', { rev: 0, state: { ...freshState(), reason: 'Gone' } })
      expect(r.status).toBe(401)
      expect(r.json).toMatchObject({ code: 'signed_out' })
      expect(b.cookie).toBe('')
    } finally { setDb(db) }
  })
  it('needs a login', async () => {
    for (const r of [await new Browser().post('sync', {}), await new Browser().get('me'), await new Browser().get('activity'), await new Browser().get('download'), await new Browser().post('clear-log', {})]) expect(r.status).toBe(401)
  })
})

describe('activity log', () => {
  it('records each thing once, even when it is sent twice', async () => {
    const { b } = await join()
    const events = [ev('answer', { q: 's-stop-h1', rule: 's-stop', ok: false, given: 'In the crosswalk', where: 'test', ms: 4200 }), ev('answer', { q: 's-yield-h1', rule: 's-yield', ok: true, where: 'test', ms: 1800 })]
    await b.post('sync', { events })
    await b.post('sync', { events })
    const r = (await b.get('activity?show=practice')).json
    expect(r.events).toHaveLength(2)
    expect(r.summary).toMatchObject({ answers: 2, right: 1, ms: 3000 })
    expect(r.events.find((e: { data: { ok: boolean } }) => !e.data.ok).data).toEqual(events[0].data)
  })
  it('records logins, failed logins and logouts', async () => {
    const { b, username } = await join()
    await new Browser().post('login', { username, password: 'not the password' })
    await b.post('logout')
    await b.post('login', { username, password: PASS })
    expect((await b.get('activity?show=account')).json.events.map((e: { type: string }) => e.type)).toEqual(['logged_in', 'logged_out', 'login_failed', 'signed_up'])
  })
  it('shows people only their own log', async () => {
    const a = await join(); const c = await join()
    await a.b.post('sync', { events: [ev('destination_saved')] })
    const seen = (await c.b.get('activity')).text + (await c.b.get('download')).text
    expect(seen).not.toContain('destination_saved')
  })
  it('pages through a long log without gaps or repeats', async () => {
    const { b } = await join()
    const at = new Date().toISOString()
    for (let i = 0; i < 2; i++) await b.post('sync', { events: Array.from({ length: 65 }, (_, k) => ev('number_card', { card: `${i}-${k}` }, at)) })
    const seen: string[] = []
    let next: string | null = ''
    while (next !== null) { const r: { events: { id: string }[]; next: string | null } = (await b.get(`activity${next ? `?before=${encodeURIComponent(next)}` : ''}`)).json; seen.push(...r.events.map((e) => e.id)); next = r.next }
    expect(seen).toHaveLength(131)
    expect(new Set(seen).size).toBe(131)
  })
  it('loses nothing when a page ends in the middle of a millisecond', async () => {
    const { b, id } = await join()
    await db.query(`insert into events (user_id, at, type) select $1, '2026-12-22T09:00:00Z'::timestamptz + n * interval '1 microsecond', 'left_early' from generate_series(1, 160) n`, [id])
    const seen: string[] = []
    let next: string | null = ''
    while (next !== null && seen.length < 400) { const r: { events: { id: string; at: string }[]; next: string | null } = (await b.get(`activity${next ? `?before=${encodeURIComponent(next)}` : ''}`)).json; seen.push(...r.events.map((e) => e.id)); next = r.next }
    expect(new Set(seen).size).toBe(161)
    expect(seen).toHaveLength(161)
  })
  it('keeps only known events, fields and sensible times', () => {
    const now = Date.parse('2026-12-22T12:00:00Z')
    expect(cleanEvent({ id: 'x', at: '', type: 'answer' })).toBeNull()
    expect(cleanEvent({ ...ev('hacked') })).toBeNull()
    expect(cleanEvent({ ...ev('__proto__') })).toBeNull()
    expect(cleanEvent({ ...ev('logged_in') })).toBeNull()
    expect(cleanEvent(ev('answer', { ok: 'yes', ms: 1e99, given: 'a'.repeat(999), extra: 1, q: 'a\u0000b' }))!.data).toEqual({ ms: 1e9, given: 'a'.repeat(300), q: 'ab' })
    expect(cleanEvent(ev('screen', {}, '2036-01-01T00:00:00Z'), now)!.at).toBe('2026-12-22T12:00:00.000Z')
    expect(cleanEvent(ev('screen', {}, '2026-12-22T11:00:00Z'), now)!.at).toBe('2026-12-22T11:00:00.000Z')
  })
  it('downloads as a spreadsheet that cannot run formulas', async () => {
    const { b } = await join()
    await b.post('sync', { events: [ev('answer', { q: 's-stop-1', ok: true, given: '=HYPERLINK("http://x")' }), ev('answer', { given: 'one, "two"' })] })
    const r = await b.get('download')
    expect(r.headers.get('content-type')).toContain('text/csv')
    expect(r.text).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(r.text).toContain('"one, ""two"""')
    expect(r.text.split('\r\n')[0]).toBe('time,what,q,rule,ok,given,where,ms,day,right,total,other')
  })
  it('streams long activity logs across pages without gaps or repeats', async () => {
    const { b, id } = await join()
    await db.query(
      `insert into events (user_id, at, type, data)
       select $1, '2026-12-22T09:00:00Z'::timestamptz + n * interval '1 microsecond', 'number_card', jsonb_build_object('card', 'c-' || n)
       from generate_series(1, 2200) n`, [id])
    const r = await b.get('download')
    expect(r.status).toBe(200)
    const lines = r.text.trimEnd().split('\r\n')
    expect(lines).toHaveLength(2202)
    expect(lines[0]).toBe('time,what,q,rule,ok,given,where,ms,day,right,total,other')
    const cards = lines.filter((l) => l.includes(',number_card,'))
    expect(cards).toHaveLength(2200)
    expect(new Set(cards).size).toBe(2200)
  })
  it('clears only the caller activity log while keeping progress, signals, models and other users intact', async () => {
    const ana = await join(undefined, { state: { ...freshState(), reason: 'Keep me' } })
    const ben = await join()
    const visit = randomUUID()
    await ana.b.post('sync', { events: [ev('screen', { name: 'home' }), ev('replayed', { rule: 's-stop' })] })
    await ben.b.post('sync', { events: [ev('destination_saved')] })
    await ana.b.post('learn', {
      epoch: 0,
      signals: [{ visit, seq: 1, epoch: 0, at: new Date().toISOString(), about: 's-stop', q: 's-stop-1', kind: 'mc', topic: 'rules', where: 'study', ok: true, given: 'Stop', chars: 50, hard: false, taught: false, guessed: false, hour: 10, weekday: 1, pos: 1 }],
      seen: { [visit]: 1 },
      model: { version: 'm1', answers: 1, seen: { [visit]: 1 }, data: { ok: true } },
    })
    expect((await ana.b.get('clear-log')).status).toBe(405)
    expect((await ana.b.post('clear-log', {}, { origin: 'https://evil.test' })).status).toBe(403)
    const wrongUser = await ana.b.post('clear-log', {}, { 'x-user': ben.id })
    expect(wrongUser.status).toBe(401)
    expect(wrongUser.json).toMatchObject({ code: 'other_user' })
    expect(wrongUser.set).toBeNull()
    await db.query(`update sessions set last_seen = now() - interval '2 days' where user_id = $1`, [ana.id])
    const cleared = await ana.b.post('clear-log', {})
    expect(cleared.status).toBe(200)
    expect(cleared.json).toEqual({ ok: true, deleted: 3 })
    expect(cleared.set).toMatch(/Max-Age=5184000/)
    expect((await ana.b.get('activity')).json.events).toEqual([])
    expect((await ana.b.get('download')).text).toBe('time,what,q,rule,ok,given,where,ms,day,right,total,other\r\n')
    expect((await ana.b.get('me')).json).toMatchObject({ state: { reason: 'Keep me' }, rev: 1 })
    expect((await db.query<{ n: number }>('select count(*)::int as n from answer_signals where user_id = $1', [ana.id])).rows[0].n).toBe(1)
    expect((await ana.b.get('learn?epoch=0')).json.model).toMatchObject({ answers: 1 })
    expect((await ben.b.get('activity')).json.events.some((e: { type: string }) => e.type === 'destination_saved')).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { handle } from '../server/app'
import { setDb } from '../server/db'
import { Browser, HOST, PASS, db, ev, join, name } from './api-helpers'

describe('attacks', () => {
  it('blocks password guessing, and does not lock the owner out', async () => {
    const { username } = await join()
    const bad = new Browser()
    const codes = []
    for (let i = 0; i < 12; i++) codes.push((await bad.post('login', { username, password: `guess number ${i}` })).status)
    expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true)
    expect(codes.slice(10)).toEqual([429, 429])
    const blocked = await bad.post('login', { username, password: PASS })
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('retry-after'))).toBe(900)
    expect((await new Browser().post('login', { username, password: PASS })).status).toBe(200)
  }, 30_000)
  it('counts guesses sent at the same moment', async () => {
    const { username } = await join()
    const bad = new Browser()
    const codes = await Promise.all(Array.from({ length: 16 }, (_, i) => bad.post('login', { username, password: `guess number ${i}` }).then((r) => r.status)))
    expect(codes.filter((c) => c === 401).length).toBeLessThanOrEqual(10)
  }, 30_000)
  it('limits how many accounts one address can make', async () => {
    const b = new Browser()
    const codes = []
    for (let i = 0; i < 6; i++) codes.push((await b.post('signup', { username: name(), password: PASS })).status)
    expect(codes).toEqual([201, 201, 201, 201, 201, 429])
  }, 30_000)
  it('ignores requests from other sites', async () => {
    const { b } = await join()
    for (const origin of ['https://evil.test', 'null', `https://${HOST}.evil.test`]) expect((await b.post('sync', {}, { origin })).status, origin).toBe(403)
    const r = await handle(new Request(`https://${HOST}/api/logout`, { method: 'POST', headers: { host: HOST, 'content-type': 'application/json', cookie: b.cookie }, body: '{}' }))
    expect(r.status).toBe(403)
    expect((await b.post('sync', {}, { 'content-type': 'text/plain' })).status).toBe(415)
    expect((await b.post('sync', {}, { 'content-type': 'application/json-patch+json' })).status).toBe(415)
    expect((await b.post('sync', {}, { 'content-type': 'Application/JSON; charset=utf-8' })).status).toBe(200)
  })
  it('treats SQL in any field as plain text', async () => {
    const { b, username, id } = await join()
    expect((await new Browser().post('login', { username: `${username}' or '1'='1`, password: PASS })).status).toBe(401)
    await b.post('sync', { events: [ev('answer', { q: `x'); drop table users; --`, ok: true })] })
    expect((await b.get(`activity?show=all&before=2026-01-01T00:00:00Z_1;drop`)).status).toBe(200)
    expect((await db.query('select 1 from users where id = $1', [id])).rows).toHaveLength(1)
  })
  it('refuses broken and oversized requests', async () => {
    const { b } = await join()
    expect((await b.post('sync', { state: 'nope' })).status).toBe(400)
    expect((await b.post('sync', { state: { v: 2, concepts: {}, x: 'y'.repeat(260_000) } })).status).toBe(413)
    expect((await b.send('POST', 'sync', 'x'.repeat(410_000))).status).toBe(413)
    expect((await b.get('login')).status).toBe(405)
    expect((await b.get('nothing')).status).toBe(404)
    expect((await b.get('constructor')).status).toBe(404)
  })
  it('hides the cause of a server error', async () => {
    setDb({ query: () => Promise.reject(new Error('secret-host refused')) })
    const r = await new Browser().post('login', { username: 'sam', password: PASS })
    setDb(db)
    expect(r.status).toBe(500)
    expect(r.text).not.toContain('secret-host')
  })
})

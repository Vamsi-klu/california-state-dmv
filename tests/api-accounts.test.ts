import { describe, expect, it } from 'vitest'
import { handle } from '../server/app'
import { checkPassword, hashPassword, passwordProblem, usernameProblem } from '../server/security'
import { Browser, HOST, PASS, db, ev, join, name } from './api-helpers'

describe('passwords', () => {
  it('stores salted hashes that only match the right password', async () => {
    const [a, b] = await Promise.all([hashPassword(PASS), hashPassword(PASS)])
    expect(a).not.toBe(b)
    expect(a).not.toContain('orange')
    expect(a).toMatch(/^scrypt\$65536\$8\$1\$/)
    expect(await checkPassword(PASS, a)).toBe(true)
    expect(await checkPassword(PASS + ' ', a)).toBe(false)
  })
  it('still verifies existing scrypt p=2 password hashes from live accounts', async () => {
    const legacy = 'scrypt$65536$8$2$bGVnYWN5U2FsdFNpeHRuIQ$5zVJm_XDndMREss8-hZjopXopHtnzEZOzdlX2--ToPg'
    expect(await checkPassword(PASS, legacy)).toBe(true)
    expect(await checkPassword('wrong password here', legacy)).toBe(false)
  })
  it('turns down weak passwords and odd usernames', () => {
    for (const p of ['short', 'password123', 'Password1234!', 'aaaaaaaaaaaa', '1234567890', 'sam-sam-sam-99']) expect(passwordProblem(p, 'sam'), p).toBeTruthy()
    for (const p of [PASS, 'T7#kq9!vLm2x', 'four wet otters dancing']) expect(passwordProblem(p, 'sam'), p).toBeNull()
    for (const u of ['ab', '-abc', 'has space', 'a'.repeat(31), 'emoji🚗', '<b>x</b>']) expect(usernameProblem(u), u).toBeTruthy()
    for (const u of ['sam', 'Sam.Lee-99', 'a_b']) expect(usernameProblem(u), u).toBeNull()
  })
})

describe('accounts', () => {
  it('signs up, stays signed in, logs out, and logs in again', async () => {
    const { b, username } = await join()
    expect((await b.get('me')).json.user.username).toBe(username)
    const old = b.cookie
    expect((await b.post('logout')).status).toBe(200)
    b.cookie = old
    expect((await b.get('me')).status).toBe(401)
    expect((await b.post('login', { username: username.toUpperCase(), password: PASS })).status).toBe(200)
    expect((await b.get('me')).status).toBe(200)
  })
  it('sets a cookie that scripts and other sites cannot use', async () => {
    const r = await new Browser().post('signup', { username: name(), password: PASS })
    expect(r.set).toMatch(/^__Host-trip=[\w-]{43}; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/)
    expect(r.headers.get('cache-control')).toBe('no-store')
  })
  it('never stores or returns the password, the recovery code or the session token', async () => {
    const { b, username, code, id } = await join()
    const rows = JSON.stringify((await db.query('select * from users where id = $1', [id])).rows) + JSON.stringify((await db.query('select * from sessions where user_id = $1', [id])).rows)
    for (const secret of [PASS, code, code.replace(/-/g, ''), b.cookie.split('=')[1]]) expect(rows).not.toContain(secret)
    const me = (await b.get('me')).text + (await b.post('login', { username, password: PASS })).text
    expect(me).not.toMatch(/hash|scrypt/)
  })
  it('treats Sam and sam as the same name', async () => {
    const { username } = await join()
    const r = await new Browser().post('signup', { username: username.toUpperCase(), password: PASS })
    expect(r.status).toBe(409)
  })
  it('gives the same answer for a wrong password and an unknown name', async () => {
    const { username } = await join()
    const a = await new Browser().post('login', { username, password: 'not the password' })
    const b = await new Browser().post('login', { username: name(), password: 'not the password' })
    expect([a.status, a.json]).toEqual([b.status, b.json])
    expect(a.status).toBe(401)
  })
  it('ends a session when it expires', async () => {
    const { b, id } = await join()
    await db.query(`update sessions set expires_at = now() - interval '1 minute' where user_id = $1`, [id])
    const r = await b.get('me')
    expect(r.status).toBe(401)
    expect(b.cookie).toBe('')
  })
  it('renews the cookie once a day for someone who keeps coming back', async () => {
    const { b, id } = await join()
    expect((await b.get('me')).set).toBeNull()
    await db.query(`update sessions set last_seen = now() - interval '2 days', expires_at = now() + interval '3 days' where user_id = $1`, [id])
    expect((await b.get('me')).set).toMatch(/Max-Age=5184000/)
    expect((await db.query<{ far: boolean }>(`select expires_at > now() + interval '50 days' as far from sessions where user_id = $1`, [id])).rows[0].far).toBe(true)
    await db.query(`update sessions set last_seen = now() - interval '2 days' where user_id = $1`, [id])
    expect((await b.post('code', { password: PASS })).set).toMatch(/Max-Age=5184000/)
    await db.query(`update sessions set last_seen = now() - interval '2 days' where user_id = $1`, [id])
    expect((await b.post('password', { current: PASS, next: 'purple kettle ninety' })).set).toMatch(/Max-Age=5184000/)
  })
  it('answers GET and HEAD on health, and rejects HEAD elsewhere', async () => {
    const b = new Browser()
    expect(await b.get('health')).toMatchObject({ status: 200, json: { ok: true } })
    const head = await handle(new Request(`https://${HOST}/api/health`, { method: 'HEAD', headers: { host: HOST } }))
    expect([head.status, await head.text()]).toEqual([200, ''])
    expect((await handle(new Request(`https://${HOST}/api/me`, { method: 'HEAD', headers: { host: HOST } }))).status).toBe(405)
  })
  it('changes the password and signs out other devices', async () => {
    const { b, username } = await join()
    const other = new Browser()
    await other.post('login', { username, password: PASS })
    expect((await b.post('password', { current: 'wrong one here', next: 'purple kettle ninety' })).status).toBe(401)
    expect((await b.post('password', { current: PASS, next: 'short' })).status).toBe(400)
    expect((await b.post('password', { current: PASS, next: 'purple kettle ninety' })).status).toBe(200)
    expect((await b.get('me')).status).toBe(200)
    expect((await other.get('me')).status).toBe(401)
    expect((await other.post('login', { username, password: PASS })).status).toBe(401)
    expect((await other.post('login', { username, password: 'purple kettle ninety' })).status).toBe(200)
  })
  it('resets a forgotten password with the recovery code, once', async () => {
    const { b, username, code } = await join()
    const c = new Browser()
    expect((await c.post('recover', { username, code: 'AAAA-BBBB-CCCC-DDDD-EEEE', password: 'purple kettle ninety' })).status).toBe(401)
    const r = await c.post('recover', { username, code: code.toLowerCase().replace(/-/g, ' '), password: 'purple kettle ninety' })
    expect(r.status).toBe(200)
    expect(r.json.recoveryCode).not.toBe(code)
    expect((await b.get('me')).status).toBe(401)
    expect((await new Browser().post('recover', { username, code, password: 'another good phrase' })).status).toBe(401)
    expect((await new Browser().post('login', { username, password: 'purple kettle ninety' })).status).toBe(200)
  })
  it('makes a new recovery code, and the old one stops working', async () => {
    const { b, username, code } = await join()
    expect((await b.post('code', { password: 'wrong one here' })).status).toBe(401)
    const next = (await b.post('code', { password: PASS })).json.recoveryCode
    expect(next).toMatch(/^([0-9A-Z]{4}-){4}[0-9A-Z]{4}$/)
    expect((await new Browser().post('recover', { username, code, password: 'purple kettle ninety' })).status).toBe(401)
    expect((await new Browser().post('recover', { username, code: next, password: 'purple kettle ninety' })).status).toBe(200)
  })
  it('logs out everywhere', async () => {
    const { b, username } = await join()
    const other = new Browser()
    await other.post('login', { username, password: PASS })
    await b.post('logout', { everywhere: true })
    expect((await other.get('me')).status).toBe(401)
  })
  it('deletes the account and everything in it', async () => {
    const { b, username, id } = await join()
    await b.post('sync', { events: [ev('replayed', { rule: 's-stop' })] })
    expect((await b.post('delete', { password: 'wrong one here' })).status).toBe(401)
    expect((await b.post('delete', { password: PASS })).status).toBe(200)
    for (const t of ['events', 'sessions']) expect((await db.query(`select 1 from ${t} where user_id = $1`, [id])).rows).toEqual([])
    expect((await new Browser().post('login', { username, password: PASS })).status).toBe(401)
  })
})

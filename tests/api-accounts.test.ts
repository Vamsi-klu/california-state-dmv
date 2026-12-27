import { describe, expect, it, vi } from 'vitest'
import { BANK } from '../bank'
import { handle } from '../server/app'
import { setDb } from '../server/db'
import { checkPassword, hashPassword, needsRehash, passwordProblem, usernameProblem } from '../server/security'
import { Browser, HOST, PASS, db, ev, join, name } from './api-helpers'

/** Hashes of PASS: from the first live accounts, which is stronger than today's, and a weak one. */
const STRONGER = 'scrypt$65536$8$2$bGVnYWN5U2FsdFNpeHRuIQ$5zVJm_XDndMREss8-hZjopXopHtnzEZOzdlX2--ToPg'
const WEAK = 'scrypt$16384$8$1$d2Vha1NhbHRTaXh0ZWVuIQ$6S41VRSh5JmnbP2Gd73zoNMeNMyBfcRx1uYisILrOyQ'

describe('passwords', () => {
  it('stores salted hashes that only match the right password', async () => {
    const [a, b] = await Promise.all([hashPassword(PASS), hashPassword(PASS)])
    expect(a).not.toBe(b)
    expect(a).not.toContain('orange')
    expect(a).toMatch(/^scrypt\$65536\$8\$1\$/)
    expect(needsRehash(a)).toBe(false)
    expect(await checkPassword(PASS, a)).toBe(true)
    expect(await checkPassword(PASS + ' ', a)).toBe(false)
  })
  it('still accepts hashes with other settings, and replaces only the weaker ones', async () => {
    for (const [hash, replace] of [[STRONGER, false], [WEAK, true]] as const) {
      expect(needsRehash(hash)).toBe(replace)
      expect(await checkPassword(PASS, hash)).toBe(true)
      expect(await checkPassword('wrong password here', hash)).toBe(false)
    }
    for (const odd of ['', 'md5$1$2$3$4$5', 'scrypt$x$8$1$a$b']) expect(needsRehash(odd), odd).toBe(true)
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
  it('replaces a weak password hash in the background on login, and leaves a stronger one alone', async () => {
    const [weak, strong] = await Promise.all([join(), join()]), hashOf = async (id: string) => (await db.query<{ password_hash: string }>('select password_hash from users where id = $1', [id])).rows[0].password_hash
    await db.query('update users set password_hash = $2 where id = $1', [strong.id, STRONGER])
    await db.query('update users set password_hash = $2 where id = $1', [weak.id, WEAK])
    for (const { username } of [strong, weak]) {
      const r = await new Browser().post('login', { username, password: PASS })
      expect(r.status).toBe(200)
      expect(r.json.bankVersion).toBe(BANK.version)
    }
    await vi.waitFor(async () => expect(await hashOf(weak.id)).toMatch(/^scrypt\$65536\$8\$1\$/), { timeout: 10_000 })
    expect(await hashOf(strong.id)).toBe(STRONGER)
    for (const { username } of [strong, weak]) expect((await new Browser().post('login', { username, password: PASS })).status).toBe(200)
  })
  it('returns bankVersion on signup and login, and completes login in 3 SQL round-trips', async () => {
    const u = name()
    const signupRes = await new Browser().post('signup', { username: u, password: PASS })
    expect(signupRes.status).toBe(201)
    expect(signupRes.json.bankVersion).toBe(BANK.version)
    let queries = 0
    setDb({
      query: <T,>(sql: string, params?: unknown[]) => {
        if (!sql.includes('delete from attempts where at <')) queries++
        return db.query<T>(sql, params)
      },
    })
    try {
      const loginRes = await new Browser().post('login', { username: u, password: PASS })
      expect(loginRes.status).toBe(200)
      expect(loginRes.json.bankVersion).toBe(BANK.version)
      expect(queries).toBe(3)
    } finally { setDb(db) }
  })
  it('warms the database non-blockingly when GET /api/me has no session cookie', async () => {
    let warmed = 0
    setDb({
      query: async <T,>(sql: string, params?: unknown[]) => {
        if (sql === 'select 1') {
          warmed++
          throw new Error('cold wakeup failed')
        }
        return db.query<T>(sql, params)
      },
    })
    try {
      const r = await new Browser().get('me')
      expect(r.status).toBe(401)
      expect(r.json).toMatchObject({ code: 'signed_out' })
      expect(warmed).toBe(1)
    } finally { setDb(db) }
  })
})

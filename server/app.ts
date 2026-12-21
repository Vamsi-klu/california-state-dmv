import { getDb } from './db.js'
import { cleanEvent } from './events.js'
import { checkPassword, hashPassword, newRecoveryCode, newToken, passwordProblem, recoveryKey, sameText, scramble, sha256, usernameProblem, wasteTime } from './security.js'

const COOKIE = '__Host-trip'
const SESSION_DAYS = 60
const MAX_BODY = 400_000
const MAX_STATE = 250_000
const MAX_EVENTS = 200
const EVENTS_PER_DAY = 10_000

interface User { id: string; username: string; password_hash: string; recovery_hash: string; state: unknown; state_rev: number }
class Stop extends Error { constructor(readonly status: number, readonly code: string, message: string, readonly extra: object = {}) { super(message) } }

/* ---------- Small helpers ---------- */

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } })

const cookie = (token: string, days: number) => `${COOKIE}=${token}; Path=/; Max-Age=${days * 86_400}; HttpOnly; Secure; SameSite=Lax`
const readCookie = (req: Request): string | undefined =>
  req.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)

/** On Vercel these headers are set by the platform and cannot be faked by a visitor. */
const address = (req: Request) => req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'

/** Changes are only accepted from this site's own pages. */
const checkOrigin = (req: Request) => {
  const origin = req.headers.get('origin')
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host
  let from = ''
  try { from = new URL(origin ?? '').host } catch { /* no usable origin */ }
  if (from !== host) throw new Stop(403, 'origin', 'This request did not come from the app.')
}

const readBody = async (req: Request): Promise<Record<string, unknown>> => {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Stop(415, 'type', 'Send JSON.')
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) throw new Stop(413, 'size', 'That is too much data.')
  const text = await req.text()
  if (text.length > MAX_BODY) throw new Stop(413, 'size', 'That is too much data.')
  try {
    const v = JSON.parse(text)
    if (v && typeof v === 'object' && !Array.isArray(v)) return v
  } catch { /* handled below */ }
  throw new Stop(400, 'json', 'That request could not be read.')
}
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

const readState = (v: unknown): string | null => {
  if (v === undefined || v === null) return null
  const s = v as { v?: unknown; concepts?: unknown }
  if (typeof v !== 'object' || Array.isArray(v) || typeof s.v !== 'number' || typeof s.concepts !== 'object') throw new Stop(400, 'state', 'That progress could not be read.')
  const out = JSON.stringify(v).replace(/\\u0000/g, '')
  if (out.length > MAX_STATE) throw new Stop(413, 'size', 'That is too much data.')
  return out
}

/** Counts this try first, then checks, so many tries at once cannot slip through. */
const limit = async (key: string, max: number, minutes: number) => {
  const db = getDb()
  await db.query('insert into attempts (key) values ($1)', [key])
  const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from attempts where key = $1 and at > now() - make_interval(mins => $2)`, [key, minutes])
  if (rows[0].n > max) throw new Stop(429, 'slow_down', `Too many tries. Wait ${minutes >= 60 ? 'an hour' : `${minutes} minutes`} and try again.`)
}
const forgive = (key: string) => getDb().query('delete from attempts where key = $1', [key])

const log = (userId: string, type: string, data: object = {}) =>
  getDb().query('insert into events (user_id, at, type, data) values ($1, now(), $2, $3::jsonb)', [userId, type, JSON.stringify(data)])

const findUser = async (username: string): Promise<User | undefined> =>
  (await getDb().query<User>('select * from users where username_key = $1', [username.toLowerCase()])).rows[0]

const openSession = async (userId: string): Promise<string> => {
  const token = newToken()
  await getDb().query(`insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`, [sha256(token), userId, SESSION_DAYS])
  await getDb().query(`delete from sessions where user_id = $1 and expires_at < now()`, [userId])
  return token
}

const view = (u: Pick<User, 'id' | 'username' | 'state' | 'state_rev'>) => ({ user: { id: u.id, username: u.username }, state: u.state ?? null, rev: u.state_rev })

/** The signed-in user, and a fresh cookie once a day so regular users stay signed in. */
const requireUser = async (req: Request): Promise<{ user: User; tokenHash: string; headers: Record<string, string> }> => {
  const token = readCookie(req)
  if (!token) throw new Stop(401, 'signed_out', 'Log in to continue.')
  const tokenHash = sha256(token)
  const { rows } = await getDb().query<User & { stale: boolean }>(
    `select u.*, s.last_seen < now() - interval '1 day' as stale from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`, [tokenHash])
  const user = rows[0]
  if (!user) throw new Stop(401, 'signed_out', 'Log in to continue.', { clear: true })
  if (!user.stale) return { user, tokenHash, headers: {} }
  await getDb().query(`update sessions set last_seen = now(), expires_at = now() + make_interval(days => $2) where token_hash = $1`, [tokenHash, SESSION_DAYS])
  return { user, tokenHash, headers: { 'set-cookie': cookie(token, SESSION_DAYS) } }
}

/* ---------- Actions ---------- */

type Action = (req: Request) => Promise<Response>

const signup: Action = async (req) => {
  const b = await readBody(req)
  const username = text(b.username).trim()
  const password = text(b.password)
  const problem = usernameProblem(username) ?? passwordProblem(password, username)
  if (problem) throw new Stop(400, 'invalid', problem)
  const state = readState(b.state)
  await limit(`signup:${scramble(address(req))}`, 5, 60)
  const code = newRecoveryCode()
  const { rows } = await getDb().query<User>(
    `insert into users (username, username_key, password_hash, recovery_hash, state, state_rev) values ($1, $2, $3, $4, $5::jsonb, case when $5::text is null then 0 else 1 end)
     on conflict (username_key) do nothing returning *`,
    [username, username.toLowerCase(), await hashPassword(password), recoveryKey(code), state])
  const user = rows[0]
  if (!user) throw new Stop(409, 'taken', 'That username is taken. Try another one.')
  await log(user.id, 'signed_up')
  return reply(201, { ...view(user), recoveryCode: code }, { 'set-cookie': cookie(await openSession(user.id), SESSION_DAYS) })
}

const login: Action = async (req) => {
  const b = await readBody(req)
  const username = text(b.username).trim().slice(0, 100)
  const password = text(b.password).slice(0, 1000)
  if (!username || !password) throw new Stop(400, 'invalid', 'Enter your username and password.')
  const ip = scramble(address(req))
  const pair = `login:${scramble(username.toLowerCase())}:${ip}`
  await limit(pair, 10, 15)
  await limit(`login-ip:${ip}`, 50, 15)
  await limit(`login-user:${scramble(username.toLowerCase())}`, 100, 60)
  const user = await findUser(username)
  const ok = user ? await checkPassword(password, user.password_hash) : await wasteTime(password)
  if (!user || !ok) {
    if (user) await log(user.id, 'login_failed')
    throw new Stop(401, 'wrong', 'That username and password do not match.')
  }
  await forgive(pair)
  await log(user.id, 'logged_in')
  return reply(200, view(user), { 'set-cookie': cookie(await openSession(user.id), SESSION_DAYS) })
}

const recover: Action = async (req) => {
  const b = await readBody(req)
  const username = text(b.username).trim().slice(0, 100)
  const password = text(b.password)
  const ip = scramble(address(req))
  await limit(`recover:${ip}`, 10, 60)
  const user = await findUser(username)
  if (!user || !sameText(recoveryKey(text(b.code)), user.recovery_hash)) throw new Stop(401, 'wrong', 'That username and recovery code do not match.')
  const problem = passwordProblem(password, user.username)
  if (problem) throw new Stop(400, 'invalid', problem)
  const code = newRecoveryCode()
  await getDb().query('update users set password_hash = $2, recovery_hash = $3 where id = $1', [user.id, await hashPassword(password), recoveryKey(code)])
  await getDb().query('delete from sessions where user_id = $1', [user.id])
  await log(user.id, 'password_reset')
  return reply(200, { ...view(user), recoveryCode: code }, { 'set-cookie': cookie(await openSession(user.id), SESSION_DAYS) })
}

const me: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  return reply(200, view(user), headers)
}

const logout: Action = async (req) => {
  const b = await readBody(req)
  const token = readCookie(req)
  if (token) {
    const { rows } = await getDb().query<{ user_id: string }>('delete from sessions where token_hash = $1 returning user_id', [sha256(token)])
    if (rows[0]) {
      if (b.everywhere === true) await getDb().query('delete from sessions where user_id = $1', [rows[0].user_id])
      await log(rows[0].user_id, b.everywhere === true ? 'logged_out_everywhere' : 'logged_out')
    }
  }
  return reply(200, { ok: true }, { 'set-cookie': cookie('', 0) })
}

const changePassword: Action = async (req) => {
  const { user, tokenHash } = await requireUser(req)
  const b = await readBody(req)
  await limit(`password:${user.id}`, 10, 15)
  if (!(await checkPassword(text(b.current).slice(0, 1000), user.password_hash))) throw new Stop(401, 'wrong', 'Your current password is not right.')
  const next = text(b.next)
  const problem = passwordProblem(next, user.username)
  if (problem) throw new Stop(400, 'invalid', problem)
  await getDb().query('update users set password_hash = $2 where id = $1', [user.id, await hashPassword(next)])
  await getDb().query('delete from sessions where user_id = $1 and token_hash <> $2', [user.id, tokenHash])
  await log(user.id, 'password_changed')
  return reply(200, { ok: true })
}

const newCode: Action = async (req) => {
  const { user } = await requireUser(req)
  const b = await readBody(req)
  await limit(`password:${user.id}`, 10, 15)
  if (!(await checkPassword(text(b.password).slice(0, 1000), user.password_hash))) throw new Stop(401, 'wrong', 'Your password is not right.')
  const code = newRecoveryCode()
  await getDb().query('update users set recovery_hash = $2 where id = $1', [user.id, recoveryKey(code)])
  await log(user.id, 'recovery_code_made')
  return reply(200, { recoveryCode: code })
}

const deleteAccount: Action = async (req) => {
  const { user } = await requireUser(req)
  const b = await readBody(req)
  await limit(`password:${user.id}`, 10, 15)
  if (!(await checkPassword(text(b.password).slice(0, 1000), user.password_hash))) throw new Stop(401, 'wrong', 'Your password is not right.')
  await getDb().query('delete from users where id = $1', [user.id])
  return reply(200, { ok: true }, { 'set-cookie': cookie('', 0) })
}

/** Saves the log first, then progress. If another device saved newer progress, sends that back to be combined. */
const sync: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  const b = await readBody(req)
  const events = (Array.isArray(b.events) ? b.events : []).slice(0, MAX_EVENTS).map((e) => cleanEvent(e)).filter((e) => e !== null)
  if (events.length) {
    const { rows } = await getDb().query<{ n: number }>(`select count(*)::int as n from events where user_id = $1 and received_at > now() - interval '1 day'`, [user.id])
    if (rows[0].n < EVENTS_PER_DAY) {
      await getDb().query(
        `insert into events (user_id, client_id, at, type, data)
         select $1, (e->>'id')::uuid, (e->>'at')::timestamptz, e->>'type', e->'data' from jsonb_array_elements($2::jsonb) e
         on conflict (user_id, client_id) do nothing`, [user.id, JSON.stringify(events)])
    }
  }
  const state = readState(b.state)
  if (state === null) return reply(200, { rev: user.state_rev }, headers)
  const { rows } = await getDb().query<{ state_rev: number }>(
    'update users set state = $3::jsonb, state_rev = state_rev + 1 where id = $1 and state_rev = $2 returning state_rev', [user.id, Number(b.rev) | 0, state])
  if (rows[0]) return reply(200, { rev: rows[0].state_rev }, headers)
  const now = await getDb().query<User>('select * from users where id = $1', [user.id])
  return reply(409, { ...view(now.rows[0]), code: 'newer' }, headers)
}

const ACCOUNT = ['signed_up', 'logged_in', 'login_failed', 'logged_out', 'logged_out_everywhere', 'password_changed', 'password_reset', 'recovery_code_made']
const PRACTICE = ['answer', 'card_read', 'day_started', 'day_finished', 'exam_started', 'exam_finished', 'coaching_started', 'coaching_finished', 'coaching_skipped', 'rest_stop', 'left_early']

const activity: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  const q = new URL(req.url).searchParams
  const show = q.get('show')
  const before = q.get('before')?.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)_(\d{1,18})$/)
  const types = show === 'practice' ? PRACTICE : show === 'account' ? ACCOUNT : null
  const { rows } = await getDb().query<{ id: string; at: Date | string; type: string; data: unknown }>(
    `select id::text as id, at, type, data from events
     where user_id = $1 and ($2::text[] is null or type = any($2)) and ($3::timestamptz is null or (events.at, events.id) < ($3::timestamptz, $4::bigint))
     order by events.at desc, events.id desc limit 51`, [user.id, types, before?.[1] ?? null, before?.[2] ?? 0])
  const page = rows.slice(0, 50).map((r) => ({ ...r, at: new Date(r.at).toISOString() }))
  const last = page[page.length - 1]
  const body: Record<string, unknown> = { events: page, next: rows.length > 50 ? `${last.at}_${last.id}` : null }
  if (!before) {
    const s = await getDb().query(
      `select count(*)::int as events, count(*) filter (where type = 'answer')::int as answers, count(*) filter (where type = 'answer' and data->>'ok' = 'true')::int as right,
        coalesce(round(avg(least((data->>'ms')::bigint, 120000)) filter (where type = 'answer' and data ? 'ms')), 0)::int as ms, count(*) filter (where type = 'logged_in')::int as logins
       from events where user_id = $1`, [user.id])
    body.summary = s.rows[0]
  }
  return reply(200, body, headers)
}

const cell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v)
  /* Keeps spreadsheets from running a cell as a formula. */
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const download: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  const { rows } = await getDb().query<{ at: Date | string; type: string; data: Record<string, unknown> }>('select at, type, data from events where user_id = $1 order by at, id limit 100000', [user.id])
  const cols = ['q', 'rule', 'ok', 'given', 'where', 'ms', 'day', 'right', 'total']
  const lines = [['time', 'what', ...cols, 'other'].join(',')]
  for (const r of rows) {
    const rest = Object.fromEntries(Object.entries(r.data).filter(([k]) => !cols.includes(k)))
    lines.push([new Date(r.at).toISOString(), r.type, ...cols.map((c) => r.data[c]), Object.keys(rest).length ? JSON.stringify(rest) : ''].map(cell).join(','))
  }
  return new Response(lines.join('\r\n') + '\r\n', { headers: { ...headers, 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="permit-activity.csv"' } })
}

const health: Action = async () => { await getDb().query('select 1 from users limit 1'); return reply(200, { ok: true }) }

const GET: Record<string, Action> = { me, activity, download, health }
const POST: Record<string, Action> = { signup, login, recover, logout, password: changePassword, code: newCode, delete: deleteAccount, sync }

export const handle = async (req: Request): Promise<Response> => {
  const name = new URL(req.url).pathname.replace(/^\/api\//, '').replace(/\/$/, '')
  try {
    const table = req.method === 'GET' ? GET : req.method === 'POST' ? POST : null
    const action = table && Object.hasOwn(table, name) ? table[name] : undefined
    if (!action) return reply(Object.hasOwn(GET, name) || Object.hasOwn(POST, name) ? 405 : 404, { error: 'Not found.', code: 'missing' })
    if (req.method === 'POST') checkOrigin(req)
    /* Now and then, clear out old tries. */
    if (req.method === 'POST' && Math.random() < 0.02) await getDb().query(`delete from attempts where at < now() - interval '1 day'`)
    return await action(req)
  } catch (e) {
    if (e instanceof Stop) return reply(e.status, { error: e.message, code: e.code }, 'clear' in e.extra ? { 'set-cookie': cookie('', 0) } : {})
    /* The log gets the cause. The visitor does not. */
    console.error(JSON.stringify({ at: `api/${name}`, message: e instanceof Error ? e.message : String(e) }))
    return reply(500, { error: 'Something went wrong on our side. Try again in a minute.', code: 'server' })
  }
}

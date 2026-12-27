import { waitUntil } from '@vercel/functions'
import { APP } from '../src/lib/version.js'
import { getDb, together } from './db.js'
import type { Db } from './db.js'
import { cleanEvent } from './events.js'
import { checkPassword, hashPassword, needsRehash, newRecoveryCode, newToken, passwordProblem, recoveryKey, sameText, scramble, sha256, usernameProblem, wasteTime } from './security.js'
import { COLUMNS, SAVE_SIGNALS, cleanSeen, cleanSignals, toSignal } from './signals.js'

const COOKIE = '__Host-trip'
const SESSION_DAYS = 60
const MAX_BODY = 400_000
const MAX_STATE = 250_000
const MAX_EVENTS = 200
const EVENTS_PER_DAY = 10_000
const MAX_MODEL = 220_000
/** Room for a full batch of answers next to the largest models. Only for people who are signed in. */
const MAX_LEARN = 600_000
const MAX_SIGNALS = 100
const SIGNALS_PER_DAY = 5_000
/** Answers from other browsers handed over at once, and answers from before there were signals. */
const CATCH_UP = 300
const OLD_ANSWERS = 3_000
/** Answers shown one by one on the dashboard. */
const LATEST = 60
const UTF8 = new TextEncoder()

interface SlimUser { id: string; username: string; state_rev: number }
interface FullUser extends SlimUser { state: unknown }
interface AuthUser extends SlimUser { password_hash: string }
interface LearnUser extends SlimUser { has_model: boolean; since: Date | string | null }
interface BankUser extends SlimUser { bank_version: string | null; bank_updated_at: string | null }
interface ModelUser extends SlimUser {
  m_epoch: number | null; m_version: string | null; m_answers: number | null
  m_seen: unknown; m_data: unknown; m_since: Date | string | null; m_updated_at: Date | string | null
}
interface User extends FullUser { password_hash: string; recovery_hash: string }
interface StopExtra { clear?: true; retryAfter?: number }
class Stop extends Error { constructor(readonly status: number, readonly code: string, message: string, readonly extra: StopExtra = {}) { super(message) } }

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

const readBody = async (req: Request, max = MAX_BODY): Promise<Record<string, unknown>> => {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') ?? '')) throw new Stop(415, 'type', 'Send JSON.')
  if (Number(req.headers.get('content-length') ?? 0) > max) throw new Stop(413, 'size', 'That is too much data.')
  const text = await req.text()
  if (text.length > max) throw new Stop(413, 'size', 'That is too much data.')
  try {
    const v = JSON.parse(text)
    if (v && typeof v === 'object' && !Array.isArray(v)) return v
  } catch { /* handled below */ }
  throw new Stop(400, 'json', 'That request could not be read.')
}
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
/** JSON that Postgres can store. It has no way to keep a zero byte or half of an emoji. */
const toJson = (v: unknown): string => JSON.stringify(v).replace(/(?<!\\)((?:\\\\)*)\\u(?:0000|d[89a-f][0-9a-f]{2})/g, '$1')

const readState = (v: unknown): string | null => {
  if (v === undefined || v === null) return null
  const s = v as { v?: unknown; concepts?: unknown }
  if (typeof v !== 'object' || Array.isArray(v) || typeof s.v !== 'number' || typeof s.concepts !== 'object') throw new Stop(400, 'state', 'That progress could not be read.')
  const out = toJson(v)
  if (out.length > MAX_STATE) throw new Stop(413, 'size', 'That is too much data.')
  return out
}
const readRev = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 2_000_000_000 ? v : -1)

const background = (task: Promise<unknown>) => {
  const safe = task.catch(() => {})
  try { waitUntil(safe) } catch { /* local/test runtime */ }
}

/** Wakes Neon and warms the pg pool without blocking the caller. */
const warmDb = () => {
  try { background(getDb().query('select 1')) } catch { /* no db configured */ }
}

/** Counts this try first, then checks, so many tries at once cannot slip through. */
const limit = async (key: string, max: number, minutes: number) => {
  const db = getDb()
  await db.query('insert into attempts (key) values ($1)', [key])
  const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from attempts where key = $1 and at > now() - make_interval(mins => $2)`, [key, minutes])
  if (rows[0].n > max) throw new Stop(429, 'slow_down', `Too many tries. Wait ${minutes >= 60 ? 'an hour' : `${minutes} minutes`} and try again.`, { retryAfter: minutes * 60 })
}

/**
 * Checks several rate-limit buckets in two queries (one atomic insert, one CTE check).
 * Later buckets are only incremented while the first (caller-scoped) bucket is still under its cap,
 * so one attacker IP cannot fill a per-user bucket and lock out the owner.
 */
const limitMany = async (buckets: [key: string, max: number, minutes: number][]) => {
  const [first, ...rest] = buckets
  if (!rest.length) { await limit(first[0], first[1], first[2]); return }
  const db = getDb()
  const keys = buckets.map(([k]) => k)
  await db.query(
    `insert into attempts (key)
     select k from unnest($1::text[]) as k
     where k = $2 or (select count(*) from attempts where key = $2 and at > now() - make_interval(mins => $3)) < $4`,
    [keys, first[0], first[2], first[1]])
  const { rows } = await db.query<{ n: number; max: number; mins: number }>(
    `select (select count(*)::int from attempts where key = c.k and at > now() - make_interval(mins => c.mins)) as n, c.lim as max, c.mins
     from unnest($1::text[], $2::int[], $3::int[]) with ordinality as c(k, lim, mins, ord)
     order by c.ord`,
    [keys, buckets.map(([, max]) => max), buckets.map(([, , mins]) => mins)])
  const hit = rows.find((r) => r.n > r.max)
  if (hit) throw new Stop(429, 'slow_down', `Too many tries. Wait ${hit.mins >= 60 ? 'an hour' : `${hit.mins} minutes`} and try again.`, { retryAfter: hit.mins * 60 })
}
const log = (userId: string, type: string, data: object = {}, db: Db = getDb()) =>
  db.query('insert into events (user_id, at, type, data) values ($1, now(), $2, $3::jsonb)', [userId, type, JSON.stringify(data)])

const findUser = async (username: string): Promise<User | undefined> =>
  (await getDb().query<User>('select id, username, password_hash, recovery_hash, state, state_rev from users where username_key = $1', [username.toLowerCase()])).rows[0]

const openSession = async (userId: string, db: Db = getDb()): Promise<string> => {
  const token = newToken()
  await db.query(`insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`, [sha256(token), userId, SESSION_DAYS])
  return token
}

const view = (u: Pick<FullUser, 'id' | 'username' | 'state' | 'state_rev'>) => ({ user: { id: u.id, username: u.username }, state: u.state ?? null, rev: u.state_rev })

/** The version of the page that asks. Before there were versions it was 1. */
const pageOf = (req: Request): number => Number(req.headers.get('x-app')) || 1
const outdated = () => new Stop(426, 'old', 'This page is out of date. Reload it to go on.')
/** Progress saved by the updated app is not for a page from before the update. It would drop what it does not know and show the rest wrong. */
const onlyIfCurrent = (req: Request, state: unknown) => {
  const by = (state as { app?: unknown } | null)?.app
  if (typeof by === 'number' && Math.min(by, APP) > pageOf(req)) throw outdated()
}

/** The cookie belongs to the whole browser. A page that is still open from before someone else logged in must not act for them, so pages say whose they are. */
const otherUser = (req: Request, id: string): boolean => { const page = req.headers.get('x-user'); return !!page && page !== id }

/** The signed-in user, and a fresh cookie once a day so regular users stay signed in. */
async function requireUser(req: Request): Promise<{ user: SlimUser; tokenHash: string; headers: Record<string, string> }>
async function requireUser(req: Request, need: 'state'): Promise<{ user: FullUser; tokenHash: string; headers: Record<string, string> }>
async function requireUser(req: Request, need: 'auth'): Promise<{ user: AuthUser; tokenHash: string; headers: Record<string, string> }>
async function requireUser(req: Request, need: 'learn'): Promise<{ user: LearnUser; tokenHash: string; headers: Record<string, string> }>
async function requireUser(req: Request, need: 'bank'): Promise<{ user: BankUser; tokenHash: string; headers: Record<string, string> }>
async function requireUser(req: Request, need: 'model'): Promise<{ user: ModelUser; tokenHash: string; headers: Record<string, string> }>
async function requireUser(req: Request, need?: 'state' | 'auth' | 'learn' | 'bank' | 'model'): Promise<{ user: SlimUser; tokenHash: string; headers: Record<string, string> }> {
  const token = readCookie(req)
  if (!token) throw new Stop(401, 'signed_out', 'Log in to continue.')
  const tokenHash = sha256(token)
  const extra = need === 'state' ? ', u.state'
    : need === 'auth' ? ', u.password_hash'
    : need === 'learn' ? ', lm.user_id is not null as has_model, lm.since'
    : need === 'bank' ? `, bm.version as bank_version, ${exact('bm.updated_at')} as bank_updated_at`
    : need === 'model' ? ', lm.epoch as m_epoch, lm.version as m_version, lm.answers as m_answers, lm.seen as m_seen, lm.data as m_data, lm.since as m_since, lm.updated_at as m_updated_at'
    : ''
  const join = need === 'learn' || need === 'model' ? ' left join learner_models lm on lm.user_id = u.id'
    : need === 'bank' ? ' left join bank_meta bm on true'
    : ''
  const { rows } = await getDb().query<SlimUser & { stale: boolean }>(
    `select u.id, u.username, u.state_rev${extra}, s.last_seen < now() - interval '1 day' as stale from sessions s join users u on u.id = s.user_id${join} where s.token_hash = $1 and s.expires_at > now()`, [tokenHash])
  const user = rows[0]
  if (!user) throw new Stop(401, 'signed_out', 'Log in to continue.', { clear: true })
  if (otherUser(req, user.id)) throw new Stop(401, 'other_user', 'Someone else is logged in here now. Log in again to go on.')
  if (!user.stale) return { user, tokenHash, headers: {} }
  await getDb().query(`update sessions set last_seen = now(), expires_at = now() + make_interval(days => $2) where token_hash = $1`, [tokenHash, SESSION_DAYS])
  return { user, tokenHash, headers: { 'set-cookie': cookie(token, SESSION_DAYS) } }
}

/** A time exactly as Postgres keeps it. JavaScript cuts it to milliseconds, and a page that starts at a cut time repeats or skips rows. */
const exact = (column: string) => `to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`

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
  const key = username.toLowerCase()
  const taken = await getDb().query('select 1 from users where username_key = $1', [key])
  if (taken.rows[0]) throw new Stop(409, 'taken', 'That username is taken. Try another one.')
  const code = newRecoveryCode()
  const [passwordHash, rKey] = [await hashPassword(password), recoveryKey(code)]
  const created = await together(async (db) => {
    const { rows } = await db.query<FullUser>(
      `insert into users (username, username_key, password_hash, recovery_hash, state, state_rev) values ($1, $2, $3, $4, $5::jsonb, case when $5::text is null then 0 else 1 end)
       on conflict (username_key) do nothing returning id, username, state, state_rev`,
      [username, key, passwordHash, rKey, state])
    const user = rows[0]
    if (!user) return null
    const token = newToken()
    const { rows: [meta] } = await db.query<{ bank_version: string | null }>(
      `with s as (
         insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))
       ),
       e as (
         insert into events (user_id, at, type, data) values ($2, now(), 'signed_up', '{}'::jsonb)
       )
       select (select version from bank_meta limit 1) as bank_version`,
      [sha256(token), user.id, SESSION_DAYS])
    return { user, token, bankVersion: meta?.bank_version ?? null }
  })
  if (!created) throw new Stop(409, 'taken', 'That username is taken. Try another one.')
  return reply(201, { ...view(created.user), recoveryCode: code, ...(created.bankVersion ? { bankVersion: created.bankVersion } : {}) }, { 'set-cookie': cookie(created.token, SESSION_DAYS) })
}

const login: Action = async (req) => {
  const b = await readBody(req)
  const username = text(b.username).trim().slice(0, 100)
  const password = text(b.password).slice(0, 1000)
  if (!username || !password) throw new Stop(400, 'invalid', 'Enter your username and password.')
  const ip = scramble(address(req))
  const uKey = scramble(username.toLowerCase())
  const pair = `login:${uKey}:${ip}`
  const buckets: [string, number, number][] = [[pair, 10, 15], [`login-ip:${ip}`, 50, 15], [`login-user:${uKey}`, 100, 60]]
  const db = getDb()
  const keys = buckets.map(([k]) => k)
  /* Committed insert before counting so concurrent guesses always see each other's attempts. */
  await db.query(
    `insert into attempts (key)
     select k from unnest($1::text[]) as k
     where k = $2 or (select count(*) from attempts where key = $2 and at > now() - make_interval(mins => $3)) < $4`,
    [keys, pair, 15, 10])
  const { rows: [checked] } = await db.query<{
    blocked_mins: number | null; id: string | null; username: string | null
    password_hash: string | null; state: unknown; state_rev: number | null
  }>(
    `with lim as (
       select (select count(*)::int from attempts where key = c.k and at > now() - make_interval(mins => c.mins)) as n,
              c.lim as max, c.mins, c.ord
       from unnest($1::text[], $2::int[], $3::int[]) with ordinality as c(k, lim, mins, ord)
     ),
     hit as (
       select mins from lim where n > max order by ord limit 1
     ),
     u as (
       select id, username, password_hash, state, state_rev
       from users
       where username_key = $4 and not exists (select 1 from hit)
     )
     select (select mins from hit) as blocked_mins, u.id, u.username, u.password_hash, u.state, u.state_rev
     from (select 1) _ left join u on true`,
    [keys, buckets.map(([, max]) => max), buckets.map(([, , mins]) => mins), username.toLowerCase()])
  if (checked.blocked_mins !== null) {
    const mins = checked.blocked_mins
    throw new Stop(429, 'slow_down', `Too many tries. Wait ${mins >= 60 ? 'an hour' : `${mins} minutes`} and try again.`, { retryAfter: mins * 60 })
  }
  const user = checked.id ? { id: checked.id, username: checked.username!, password_hash: checked.password_hash!, state: checked.state, state_rev: checked.state_rev! } : undefined
  const ok = user ? await checkPassword(password, user.password_hash) : await wasteTime(password)
  if (!user || !ok) {
    if (user) await log(user.id, 'login_failed')
    throw new Stop(401, 'wrong', 'That username and password do not match.')
  }
  onlyIfCurrent(req, user.state)
  const token = newToken()
  const { rows: [meta] } = await db.query<{ bank_version: string | null }>(
    `with s as (
       insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))
     ),
     e as (
       insert into events (user_id, at, type, data) values ($2, now(), 'logged_in', '{}'::jsonb)
     ),
     d as (
       delete from attempts where key = $4
     )
     select (select version from bank_meta limit 1) as bank_version`,
    [sha256(token), user.id, SESSION_DAYS, pair])
  if (needsRehash(user.password_hash)) {
    background(hashPassword(password).then((fresh) => db.query('update users set password_hash = $2 where id = $1 and password_hash = $3', [user.id, fresh, user.password_hash])))
  }
  return reply(200, { ...view(user), ...(meta?.bank_version ? { bankVersion: meta.bank_version } : {}) }, { 'set-cookie': cookie(token, SESSION_DAYS) })
}

const recover: Action = async (req) => {
  const b = await readBody(req)
  const username = text(b.username).trim().slice(0, 100)
  const password = text(b.password)
  const ip = scramble(address(req))
  const buckets: [string, number, number][] = [[`recover:${ip}`, 10, 60]]
  if (username) buckets.push([`recover-user:${scramble(username.toLowerCase())}`, 20, 60])
  await limitMany(buckets)
  const user = await findUser(username)
  if (!user || !sameText(recoveryKey(text(b.code)), user.recovery_hash)) throw new Stop(401, 'wrong', 'That username and recovery code do not match.')
  const problem = passwordProblem(password, user.username)
  if (problem) throw new Stop(400, 'invalid', problem)
  onlyIfCurrent(req, user.state)
  const code = newRecoveryCode()
  const [passwordHash, rKey] = [await hashPassword(password), recoveryKey(code)]
  const token = await together(async (db) => {
    await db.query('update users set password_hash = $2, recovery_hash = $3 where id = $1', [user.id, passwordHash, rKey])
    await db.query('delete from sessions where user_id = $1', [user.id])
    const t = await openSession(user.id, db)
    await log(user.id, 'password_reset', {}, db)
    return t
  })
  return reply(200, { ...view(user), recoveryCode: code }, { 'set-cookie': cookie(token, SESSION_DAYS) })
}

const me: Action = async (req) => {
  if (!readCookie(req)) {
    warmDb()
    throw new Stop(401, 'signed_out', 'Log in to continue.')
  }
  const { user, headers } = await requireUser(req, 'state')
  onlyIfCurrent(req, user.state)
  return reply(200, view(user), headers)
}

const logout: Action = async (req) => {
  /* Logging out empties the browser. A page from before an update does not know the unsent work of a newer one in there, so it is reloaded first. */
  if (pageOf(req) < APP) throw outdated()
  const b = await readBody(req)
  const token = readCookie(req)
  if (token) {
    const page = req.headers.get('x-user') || null
    const { rows: [row] } = await getDb().query<{ deleted: string | null; other: boolean }>(
      `with del as (
         delete from sessions where token_hash = $1 and ($2::text is null or user_id::text = $2) returning user_id
       )
       select (select user_id from del) as deleted,
              exists(select 1 from sessions where token_hash = $1 and $2::text is not null and user_id::text <> $2) as other`,
      [sha256(token), page])
    if (row?.other) return reply(200, { ok: true })
    if (row?.deleted) {
      await Promise.all([
        ...(b.everywhere === true ? [getDb().query('delete from sessions where user_id = $1', [row.deleted])] : []),
        log(row.deleted, b.everywhere === true ? 'logged_out_everywhere' : 'logged_out'),
      ])
    }
  }
  return reply(200, { ok: true }, { 'set-cookie': cookie('', 0) })
}

const changePassword: Action = async (req) => {
  const { user, tokenHash, headers } = await requireUser(req, 'auth')
  const b = await readBody(req)
  await limit(`password:${user.id}`, 10, 15)
  if (!(await checkPassword(text(b.current).slice(0, 1000), user.password_hash))) throw new Stop(401, 'wrong', 'Your current password is not right.')
  const next = text(b.next)
  const problem = passwordProblem(next, user.username)
  if (problem) throw new Stop(400, 'invalid', problem)
  const passwordHash = await hashPassword(next)
  await together(async (db) => {
    await db.query('update users set password_hash = $2 where id = $1', [user.id, passwordHash])
    await db.query('delete from sessions where user_id = $1 and token_hash <> $2', [user.id, tokenHash])
    await log(user.id, 'password_changed', {}, db)
  })
  return reply(200, { ok: true }, headers)
}

const newCode: Action = async (req) => {
  const { user, headers } = await requireUser(req, 'auth')
  const b = await readBody(req)
  await limit(`password:${user.id}`, 10, 15)
  if (!(await checkPassword(text(b.password).slice(0, 1000), user.password_hash))) throw new Stop(401, 'wrong', 'Your password is not right.')
  const code = newRecoveryCode()
  const rKey = recoveryKey(code)
  await together(async (db) => {
    await db.query('update users set recovery_hash = $2 where id = $1', [user.id, rKey])
    await log(user.id, 'recovery_code_made', {}, db)
  })
  return reply(200, { recoveryCode: code }, headers)
}

const deleteAccount: Action = async (req) => {
  const { user } = await requireUser(req, 'auth')
  const b = await readBody(req)
  await limit(`password:${user.id}`, 10, 15)
  if (!(await checkPassword(text(b.password).slice(0, 1000), user.password_hash))) throw new Stop(401, 'wrong', 'Your password is not right.')
  await getDb().query('delete from users where id = $1', [user.id])
  return reply(200, { ok: true }, { 'set-cookie': cookie('', 0) })
}

/** The version of the app that saved this progress. Before there were versions it was 1. After a rollback it can be newer than this server, and then the pages of this version have to do. */
const SAVED_BY = `least(coalesce(case when jsonb_typeof(state->'app') = 'number' then (state->>'app')::numeric end, 1), ${APP})`

/**
 * Saves the log first, then progress. If another device saved newer progress, sends that back to be combined.
 * A page that was opened before an update drops what it does not know, so it may not replace what the updated app saved. It keeps its own work and adds it after a reload.
 */
const sync: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  const b = await readBody(req)
  const events = (Array.isArray(b.events) ? b.events : []).slice(0, MAX_EVENTS).map((e) => cleanEvent(e)).filter((e) => e !== null)
  if (events.length) {
    await getDb().query(
      `insert into events (user_id, client_id, at, type, data)
       select $1, (e->>'id')::uuid, (e->>'at')::timestamptz, e->>'type', e->'data' from jsonb_array_elements($2::jsonb) e
       where (select count(*) from events where user_id = $1 and received_at > now() - interval '1 day') < $3
       on conflict (user_id, client_id) do nothing`, [user.id, JSON.stringify(events), EVENTS_PER_DAY])
  }
  const state = readState(b.state), app = pageOf(req)
  if (state === null) return reply(200, { rev: user.state_rev }, headers)
  const { rows } = await getDb().query<{ state_rev: number }>(
    `update users set state = $3::jsonb, state_rev = state_rev + 1 where id = $1 and state_rev = $2 and ${SAVED_BY} <= $4 returning state_rev`, [user.id, readRev(b.rev), state, app])
  if (rows[0]) return reply(200, { rev: rows[0].state_rev }, headers)
  const now = await getDb().query<FullUser & { newer: boolean }>(`select id, username, state, state_rev, ${SAVED_BY} > $2 as newer from users where id = $1`, [user.id, app])
  if (!now.rows[0]) throw new Stop(401, 'signed_out', 'Log in to continue.', { clear: true })
  if (now.rows[0].newer) throw outdated()
  return reply(409, { ...view(now.rows[0]), code: 'newer' }, headers)
}

/** Cached serialized question bank for warm invocations, keyed by bank version and updated_at. */
let bankCache: { db: Db; key: string; json: string } | undefined

/** The question bank. A browser that already has this version is told so instead of getting it again. */
const bank: Action = async (req) => {
  const { user, headers } = await requireUser(req, 'bank')
  if (!user.bank_version || !user.bank_updated_at) throw new Stop(503, 'empty', 'The questions are not ready yet. Try again in a minute.')
  const q = new URL(req.url).searchParams
  const have = q.get('have') ?? q.get('version')
  const key = `${user.bank_version}:${user.bank_updated_at}`
  const etag = `"${key}"`
  if (have === user.bank_version) return reply(200, { version: user.bank_version, same: true }, { etag, ...headers })
  if (req.headers.get('if-none-match')?.split(',').some((t) => t.trim().replace(/^W\//, '') === etag)) {
    return new Response(null, { status: 304, headers: { etag, 'cache-control': 'no-store', ...headers } })
  }
  const db = getDb()
  if (bankCache?.db !== db || bankCache.key !== key) {
    const { rows: [all] } = await db.query<{ bank: unknown }>(
      `with qs as (
         select fact_id, jsonb_agg(body order by sort) as questions
         from bank_questions
         group by fact_id
       )
       select jsonb_build_object(
         'version', $1::text,
         'topics', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'blurb', blurb) order by sort) from bank_topics),
         'facts', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', f.id, 'topic', f.topic_id, 'say', f.say, 'from', to_jsonb(f.asked_in), 'see', f.see, 'note', f.note, 'extra', nullif(f.extra, false),
           'questions', qs.questions)) order by f.sort) from bank_facts f left join qs on qs.fact_id = f.id)
       ) as bank`, [user.bank_version])
    bankCache = { db, key, json: JSON.stringify(all.bank) }
  }
  return new Response(bankCache.json, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', etag, ...headers } })
}

/* ---------- What the instructor learns from ---------- */

interface Model { version: string; answers: number; seen: Record<string, number>; data: string }
const readModel = (v: unknown): Model | null => {
  if (v === undefined || v === null) return null
  const m = v as { version?: unknown; answers?: unknown; seen?: unknown; data?: unknown }
  if (typeof v !== 'object' || typeof m.version !== 'string' || !/^[\w.:-]{1,64}$/.test(m.version) || !Number.isInteger(m.answers) || (m.answers as number) < 0 || (m.answers as number) > 10_000_000 || m.data === undefined || m.data === null)
    throw new Stop(400, 'model', 'That model could not be read.')
  const data = toJson(m.data)
  if (data.length > MAX_MODEL) throw new Stop(413, 'size', 'That is too much data.')
  return { version: m.version, answers: m.answers as number, seen: cleanSeen(m.seen), data }
}
const readEpoch = (v: unknown): number => { const n = Number(v); return Number.isInteger(n) && n > 0 && n <= 1_000_000 ? n : 0 }
/** When the learner last erased everything, in the form a browser hands back. */
const erasedAt = (since: Date | string | null | undefined): string | null => (since ? new Date(since).toISOString() : null)

/**
 * Saves measured answers and the latest models, then hands over every answer that this browser says it does not know. One trip does both.
 * A browser that has not heard of the last erase may still hold what was erased, so nothing it sends is saved until it knows.
 */
const learn: Action = async (req) => {
  const { user, headers } = await requireUser(req, 'learn')
  const b = await readBody(req, MAX_LEARN)
  const epoch = readEpoch(b.epoch)
  const rows = cleanSignals(b.signals, MAX_SIGNALS)
  const model = readModel(b.model)
  const db = getDb()
  let rawSince = user.since
  if (!user.has_model) {
    const { rows: [ensured] } = await db.query<{ since: Date | string | null }>(
      'insert into learner_models (user_id) values ($1) on conflict (user_id) do update set user_id = learner_models.user_id returning since', [user.id])
    rawSince = ensured?.since ?? null
  }
  const since = erasedAt(rawSince)
  if (since === (text(b.since) || null)) {
    const writes: Promise<unknown>[] = []
    if (rows.length) writes.push(db.query(SAVE_SIGNALS, [user.id, JSON.stringify(rows), since, SIGNALS_PER_DAY]))
    /* Models that learned from fewer answers never replace better ones. */
    if (model) writes.push(db.query(
      `insert into learner_models as m (user_id, epoch, version, answers, seen, data) values ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
       on conflict (user_id) do update set epoch = excluded.epoch, version = excluded.version, answers = excluded.answers, seen = excluded.seen, data = excluded.data, updated_at = now()
       where (excluded.epoch, excluded.answers) >= (m.epoch, m.answers) and m.since is not distinct from $7::timestamptz`, [user.id, epoch, model.version, model.answers, JSON.stringify(model.seen), model.data, since]))
    if (writes.length) await Promise.all(writes)
  }
  /* A browser whose models are not loaded has no use for them yet. */
  if (b.seen === null) return reply(200, { signals: [], more: false, since, now: Date.now() }, headers)
  /* Oldest first, and always in number order within one visit, so "highest number known" stays true when it takes several trips. */
  const { rows: missing } = await db.query(
    `with seen as (
       select key::uuid as visit, value::int as seq from jsonb_each_text($3::jsonb)
     ),
     keys as (
       select visit, seq, turn from (
         select a.visit, a.seq, max(a.at) over (partition by a.visit order by a.seq) as turn
         from answer_signals a left join seen k on k.visit = a.visit
         where a.user_id = $1 and a.epoch = $2 and a.seq > coalesce(k.seq, 0)
       ) x order by turn, visit, seq limit ${CATCH_UP + 1}
     )
     select ${COLUMNS.map((c) => `a.${c}`).join(', ')}
     from keys join answer_signals a on a.user_id = $1 and a.visit = keys.visit and a.seq = keys.seq
     order by keys.turn, keys.visit, keys.seq`, [user.id, epoch, JSON.stringify(cleanSeen(b.seen))])
  return reply(200, { signals: missing.slice(0, CATCH_UP).map(toSignal), more: missing.length > CATCH_UP, since, now: Date.now() }, headers)
}

/** The saved models, for a browser that has none. With `old=1` also the latest answers, and the answers from before signals were kept (skipped when `version` matches the saved model). With `catchup=1` also un-snapshotted signals after the saved model's tail. */
const learned: Action = async (req) => {
  const { user, headers } = await requireUser(req, 'model')
  const q = new URL(req.url).searchParams, epoch = readEpoch(q.get('epoch'))
  const wantOld = q.get('old') === '1'
  const wantCatchup = q.get('catchup') === '1'
  const wantVersion = q.get('version') || null
  const hasEpochModel = user.m_data !== null && user.m_data !== undefined && user.m_epoch === epoch
  const model = hasEpochModel
    ? { version: user.m_version!, answers: user.m_answers!, seen: user.m_seen, data: user.m_data, at: new Date(user.m_updated_at!).toISOString() }
    : null
  const since = erasedAt(user.m_since)
  if (!wantOld && !wantCatchup) return reply(200, { model, since, now: Date.now() }, headers)

  const modelMatches = !!model && !!wantVersion && model.version === wantVersion
  const needOldScan = wantOld && !modelMatches
  const catchupSeen = model && (!wantVersion || model.version === wantVersion) ? cleanSeen(model.seen) : {}
  const db = getDb()

  const parts: string[] = []
  const params: unknown[] = [user.id, epoch]
  let pIdx = 2
  if (wantOld) {
    parts.push(
      `coalesce((select jsonb_agg(to_jsonb(r) order by r.at desc, r.visit, r.seq desc) from (
         select ${COLUMNS.join(', ')} from answer_signals where user_id = $1 and epoch = $2 order by at desc, visit, seq desc limit ${LATEST}
       ) r), '[]'::jsonb) as recent`)
  }
  if (needOldScan) {
    params.push(since)
    const sParam = `$${++pIdx}`
    /* Log entries with `signal` have a measured answer of their own. */
    parts.push(
      `coalesce((select jsonb_agg(jsonb_build_object('at', y.at, 'data', y.data) order by y.at, y.id) from (
         select e.at, e.id, e.data from events e where e.user_id = $1 and e.type = 'answer' and e.data ? 'q' and e.data ? 'ok' and not e.data ? 'signal'
           and e.at > coalesce((select max(r.at) from events r where r.user_id = $1 and r.type = 'progress_reset'), '-infinity')
           and e.at > coalesce(${sParam}::timestamptz, '-infinity')
         order by e.at desc, e.id desc limit ${OLD_ANSWERS}
       ) y), '[]'::jsonb) as old`)
  }
  if (wantCatchup) {
    params.push(JSON.stringify(catchupSeen))
    const seenParam = `$${++pIdx}`
    parts.push(
      `coalesce((select jsonb_agg(to_jsonb(d) order by d._turn, d.visit, d.seq) from (
         with seen as (
           select key::uuid as visit, value::int as seq from jsonb_each_text(${seenParam}::jsonb)
         ),
         keys as (
           select visit, seq, turn from (
             select a.visit, a.seq, max(a.at) over (partition by a.visit order by a.seq) as turn
             from answer_signals a left join seen k on k.visit = a.visit
             where a.user_id = $1 and a.epoch = $2 and a.seq > coalesce(k.seq, 0)
           ) x order by turn, visit, seq limit ${CATCH_UP + 1}
         )
         select keys.turn as _turn, ${COLUMNS.map((c) => `a.${c}`).join(', ')}
         from keys join answer_signals a on a.user_id = $1 and a.visit = keys.visit and a.seq = keys.seq
       ) d), '[]'::jsonb) as delta`)
  }
  const { rows: [extra] } = await db.query<{
    recent?: Record<string, unknown>[]
    old?: { at: string; data: Record<string, unknown> }[]
    delta?: Record<string, unknown>[]
  }>(`select ${parts.join(', ')}`, params)

  const body: Record<string, unknown> = { model, since, now: Date.now() }
  if (wantOld) {
    body.recent = (extra.recent ?? []).map(toSignal)
    body.old = needOldScan
      ? (extra.old ?? []).map(({ at, data: d }) => ({ at: new Date(at).toISOString(), q: d.q, rule: d.rule, ok: d.ok, ms: d.ms, where: d.where }))
      : []
  }
  if (wantCatchup) {
    const missing = extra.delta ?? []
    body.delta = missing.slice(0, CATCH_UP).map(toSignal)
    body.more = missing.length > CATCH_UP
  }
  return reply(200, body, headers)
}

/** Erases every measured answer and the models. The activity log stays. */
const forget: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  await readBody(req)
  await limit(`forget:${user.id}`, 20, 15)
  /* First the date, which waits for answers that are being saved this moment and keeps out later ones. Then everything that is there. */
  const since = await together(async (db) => {
    const { rows: [m] } = await db.query<{ since: Date | string }>(
      `insert into learner_models (user_id, since) values ($1, date_trunc('milliseconds', clock_timestamp()))
       on conflict (user_id) do update set version = '', answers = 0, seen = '{}'::jsonb, data = null, since = date_trunc('milliseconds', clock_timestamp()), updated_at = now() returning since`, [user.id])
    await db.query('delete from answer_signals where user_id = $1', [user.id])
    return erasedAt(m.since)
  })
  await log(user.id, 'signals_erased')
  return reply(200, { ok: true, since, now: Date.now() }, headers)
}

/** Deletes the user's activity log while keeping progress, sessions, signals and models intact. */
const clearLog: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  await readBody(req)
  await limit(`clear-log:${user.id}`, 20, 15)
  const { rows: [{ n }] } = await getDb().query<{ n: number }>(
    'with del as (delete from events where user_id = $1 returning 1) select count(*)::int as n from del', [user.id])
  return reply(200, { ok: true, deleted: n }, headers)
}

const ACCOUNT = ['signed_up', 'logged_in', 'login_failed', 'logged_out', 'logged_out_everywhere', 'password_changed', 'password_reset', 'recovery_code_made']
const PRACTICE = ['answer', 'card_read', 'day_started', 'day_finished', 'exam_started', 'exam_finished', 'coaching_started', 'coaching_finished', 'coaching_skipped', 'rest_stop', 'left_early', 'drill_started', 'drill_finished', 'drive_started', 'drive_finished']

const activity: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  const q = new URL(req.url).searchParams
  const show = q.get('show')
  const before = q.get('before')?.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)_(\d{1,18})$/)
  const types = show === 'practice' ? PRACTICE : show === 'account' ? ACCOUNT : null
  const db = getDb()
  const pageQuery = db.query<{ id: string; at: Date | string; mark: string; type: string; data: unknown }>(
    `select id::text as id, at, ${exact('at')} as mark, type, data from events
     where user_id = $1 and ($2::text[] is null or type = any($2)) and ($3::timestamptz is null or (events.at, events.id) < ($3::timestamptz, $4::bigint))
     order by events.at desc, events.id desc limit 51`, [user.id, types, before?.[1] ?? null, before?.[2] ?? 0])
  const [{ rows }, summary] = await Promise.all([
    pageQuery,
    before ? Promise.resolve(undefined) : db.query(
      `select count(*)::int as events, count(*) filter (where type = 'answer')::int as answers, count(*) filter (where type = 'answer' and data->>'ok' = 'true')::int as right,
        coalesce(round(avg(least((data->>'ms')::bigint, 120000)) filter (where type = 'answer' and data ? 'ms')), 0)::int as ms, count(*) filter (where type = 'logged_in')::int as logins
       from events where user_id = $1`, [user.id]),
  ])
  const page = rows.slice(0, 50), last = page[page.length - 1]
  const body: Record<string, unknown> = { events: page.map(({ id, at, type, data }) => ({ id, at: new Date(at).toISOString(), type, data })), next: rows.length > 50 ? `${last.mark}_${last.id}` : null }
  if (summary) body.summary = summary.rows[0]
  return reply(200, body, headers)
}

const cell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v)
  /* Keeps spreadsheets from running a cell as a formula. Real numbers are safe, also below zero. */
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Activity log as a spreadsheet. Streamed page by page so large histories stay within Vercel's payload limit. */
const download: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  await limit(`download:${user.id}`, 30, 15)
  const db = getDb()
  const cols = ['q', 'rule', 'ok', 'given', 'where', 'ms', 'day', 'right', 'total']
  const page = async (after?: { mark: string; id: string }) => (await db.query<{ id: string; at: Date | string; mark: string; type: string; data: Record<string, unknown> }>(
    `select id::text as id, at, ${exact('at')} as mark, type, data from events
     where user_id = $1 and ($2::timestamptz is null or (at, id) > ($2::timestamptz, $3::bigint))
     order by at, id limit 1000`,
    [user.id, after?.mark ?? null, after?.id ?? null])).rows
  let rows = await page()
  const body = new ReadableStream<Uint8Array>({
    start: (c) => c.enqueue(UTF8.encode(`${['time', 'what', ...cols, 'other'].join(',')}\r\n`)),
    pull: async (c) => {
      if (!rows.length) { c.close(); return }
      const chunk = rows.map((r) => {
        const rest = Object.fromEntries(Object.entries(r.data).filter(([k]) => !cols.includes(k) && k !== 'signal'))
        return `${[new Date(r.at).toISOString(), r.type, ...cols.map((k) => r.data[k]), Object.keys(rest).length ? JSON.stringify(rest) : ''].map(cell).join(',')}\r\n`
      }).join('')
      c.enqueue(UTF8.encode(chunk))
      rows = rows.length < 1000 ? [] : await page(rows[rows.length - 1])
    },
  })
  return new Response(body, { headers: { ...headers, 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="permit-activity.csv"' } })
}

/** Every measured answer as a spreadsheet. Sent page by page, because Vercel limits a reply that is sent in one piece. */
const signals: Action = async (req) => {
  const { user, headers } = await requireUser(req)
  await limit(`signals:${user.id}`, 30, 15)
  const db = getDb()
  const cols = ['at', ...COLUMNS.filter((c) => c !== 'at'), 'received_at']
  const page = async (after?: Record<string, unknown>) => (await db.query(
    `select ${cols.join(', ')}, ${exact('at')} as mark from answer_signals where user_id = $1 and ($2::timestamptz is null or (at, visit, seq) > ($2::timestamptz, $3::uuid, $4::integer)) order by at, visit, seq limit 1000`,
    [user.id, after?.mark ?? null, after?.visit ?? null, after?.seq ?? null])).rows
  const show = (v: unknown) => cell(v instanceof Date ? v.toISOString() : v && typeof v === 'object' ? JSON.stringify(v) : v)
  let rows = await page()
  const body = new ReadableStream<Uint8Array>({
    start: (c) => c.enqueue(UTF8.encode(`${cols.join(',')}\r\n`)),
    pull: async (c) => {
      if (!rows.length) { c.close(); return }
      c.enqueue(UTF8.encode(rows.map((r) => `${cols.map((k) => show(r[k])).join(',')}\r\n`).join('')))
      rows = rows.length < 1000 ? [] : await page(rows[rows.length - 1])
    },
  })
  return new Response(body, { headers: { ...headers, 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="permit-signals.csv"' } })
}

const health: Action = async () => { await getDb().query('select 1 from users limit 1'); return reply(200, { ok: true }) }

const GET: Record<string, Action> = { me, activity, download, bank, learn: learned, signals, health }
const POST: Record<string, Action> = { signup, login, recover, logout, password: changePassword, code: newCode, delete: deleteAccount, sync, learn, forget, 'clear-log': clearLog }

export const handle = async (req: Request): Promise<Response> => {
  const name = new URL(req.url).pathname.replace(/^\/api\//, '').replace(/\/$/, '')
  try {
    if (req.method === 'HEAD' && name === 'health') {
      const out = await health(req)
      return new Response(null, { status: out.status, headers: out.headers })
    }
    const table = req.method === 'GET' ? GET : req.method === 'POST' ? POST : null
    const action = table && Object.hasOwn(table, name) ? table[name] : undefined
    if (!action) return reply(Object.hasOwn(GET, name) || Object.hasOwn(POST, name) ? 405 : 404, { error: 'Not found.', code: 'missing' })
    if (req.method === 'POST') checkOrigin(req)
    const res = await action(req)
    /* Now and then, clear out old tries and expired sessions in the background after the response is ready. */
    if (req.method === 'POST' && Math.random() < 0.02) {
      try {
        const db = getDb()
        background(db.query(`with a as (delete from attempts where at < now() - interval '1 day') delete from sessions where expires_at < now()`))
      } catch { /* no db configured */ }
    }
    return res
  } catch (e) {
    if (e instanceof Stop) {
      const headers: Record<string, string> = {}
      if (e.extra.clear) headers['set-cookie'] = cookie('', 0)
      if (e.extra.retryAfter !== undefined) headers['retry-after'] = String(e.extra.retryAfter)
      return reply(e.status, { error: e.message, code: e.code }, headers)
    }
    /* The log gets the cause. The visitor does not. */
    const pgCode = e && typeof e === 'object' && 'code' in e && typeof (e as { code: unknown }).code === 'string' ? (e as { code: string }).code : undefined
    console.error(JSON.stringify({ at: `api/${name}`, message: e instanceof Error ? e.message : String(e), ...(pgCode ? { pgCode } : {}) }))
    return reply(500, { error: 'Something went wrong on our side. Try again in a minute.', code: 'server' })
  }
}

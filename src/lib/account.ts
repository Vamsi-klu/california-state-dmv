import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { freshState, load, parseState } from './engine'
import type { State } from './engine'
import { mergeStates } from './merge'
import { APP } from './version'

export interface Account { id: string; username: string }
export interface SignedIn { user: Account; state: unknown; rev: number; recoveryCode?: string; bankVersion?: string | number }

/* ---------- Talking to the server ---------- */

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly body: Record<string, unknown> = {}) { super(message) }
}
let speaker: string | null = null
/**
 * Whose page this is. Every request says so, because the login cookie belongs to the whole browser:
 * after someone else logs in in another tab, the server must not mix this page's answers into their account.
 */
export const speakFor = (id: string | null) => { speaker = id }
export const currentSpeaker = (): string | null => speaker
/** A request that gets no answer for this long is given up, so the next one can go. */
const PATIENCE = 20_000

export const api = async <T,>(path: string, body?: unknown, keepalive: boolean | number = false): Promise<T> => {
  let res: Response
  /* Safari before version 16 has no such timer and just waits. */
  const who: Record<string, string> = { 'x-app': String(APP), ...(speaker ? { 'x-user': speaker } : {}) }, signal = AbortSignal.timeout?.(PATIENCE)
  const payload = body === undefined ? undefined : JSON.stringify(body)
  const keep = typeof keepalive === 'number' ? payload !== undefined && payload.length < keepalive : keepalive
  try {
    res = await fetch(`/api/${path}`, payload === undefined ? { cache: 'no-store', headers: who, signal } : { method: 'POST', headers: { 'content-type': 'application/json', ...who }, body: payload, keepalive: keep, signal })
  } catch (e) { throw new ApiError(0, (e as Error).name === 'TimeoutError' ? 'The site takes too long to answer. Try again in a minute.' : 'You seem to be offline. Check your connection and try again.') }
  const json = await res.json().catch(() => null) as Record<string, unknown> | null
  // Our own server always answers in JSON. Anything else came from Vercel in front of it, for example its bot check. That passes, so it counts as busy.
  if (!json) throw new ApiError(503, 'The site is busy. Try again in a minute.')
  if (!res.ok) throw new ApiError(res.status, typeof json.error === 'string' ? json.error : 'Something went wrong. Try again in a minute.', json)
  return json as T
}

/* ---------- What this browser remembers ---------- */

const WHO = 'trip:who'
/** Progress from before there were accounts. */
export const GUEST = 'dmv-road-trip'

/** What the browser refused to store, because storage is off or full. It lasts for this visit, long enough to reach the server. */
const memory = new Map<string, string>()
interface Queued { id: string; at: string; type: string; data: Data }
/** In-memory mirror of queued activity events, so `track()` never re-parses the whole queue on every tap. */
const queueCache = new Map<string, Queued[]>()
/** Window in which a fresh `settle()` from `me`/login/signup skips a duplicate `GET /api/me` on `<Trip>` mount. */
const SETTLED_MS = 30_000
/** Tracks a recent `settle()` from `me`/login/signup so mounting `<Trip>` reuses the parsed state and skips an immediate duplicate `GET /api/me`. */
let settledUser: { id: string; at: number; state: State } | null = null
/** Latest question bank version reported by the server (e.g. on login/signup/me), so cached banks skip a redundant `GET /api/bank`. */
let serverBankVersion: string | null = null
export const knownBankVersion = (): string | null => serverBankVersion
export const noteBankVersion = (v?: string | number | null) => { serverBankVersion = v === undefined || v === null || v === '' ? null : String(v) }

export const read = (k: string): string | null => { const m = memory.get(k); if (m !== undefined) return m; try { return localStorage.getItem(k) } catch { return null } }
export const write = (k: string, v: string | null) => {
  memory.delete(k)
  if (v === null) queueCache.delete(k)
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch {
    if (v !== null) memory.set(k, v)
    /* An older version left behind would look like the latest one after a reload. */
    try { localStorage.removeItem(k) } catch { /* storage is off */ }
  }
}
/** Everything stored whose name starts like this. */
export const names = (start: string): string[] => {
  let all: string[] = []
  try { all = Object.keys(localStorage) } catch { /* storage is off */ }
  return [...new Set([...all, ...memory.keys()])].filter((k) => k.startsWith(start))
}
/** The progress stored under this name, or a fresh start. Goes through `read`, so it also finds what the browser refused to store. */
export const saved = (k: string): State => load(k, { getItem: read })
/** Progress is kept under the version of the app. A page from before an update can stay open for days and keeps only what it knows, so it must not write where the updated app reads. */
const progressKeys = (id: string, app: number) => { const v = app > 1 ? `:${app}` : ''; return { state: `trip:${id}:state${v}`, rev: `trip:${id}:rev${v}`, dirty: `trip:${id}:dirty${v}` } }
export const keys = (id: string) => ({
  ...progressKeys(id, APP), events: `trip:${id}:events`,
  /* The instructor: what it learned, and answers still to be sent, a list for each time the app was opened. */
  mind: `trip:${id}:mind`, signals: `trip:${id}:signals:`,
  /* The rule last open in the rule book, to go on from there. */
  rule: `trip:${id}:rule`,
})

export const remembered = (): Account | null => {
  try { const v = JSON.parse(read(WHO) ?? 'null'); return v && typeof v.id === 'string' && typeof v.username === 'string' ? v : null } catch { return null }
}
export const remember = (a: Account | null) => write(WHO, a && JSON.stringify({ id: a.id, username: a.username }))
/** Where the questions from the 20 tests are kept, so practice works offline. */
export const BANK_KEY = 'trip:bank'
/** After logging out nothing of this account stays in this browser. The public question bank stays cached. */
export const forgetDevice = (id: string) => {
  if (settledUser?.id === id) settledUser = null
  serverBankVersion = null
  for (const k of names(`trip:${id}:`)) write(k, null)
  remember(null)
}

export const guestProgress = (): State | null => {
  const s = parseState(read(GUEST))
  return s && (Object.keys(s.concepts).length > 0 || s.reason || s.testDate) ? s : null
}
export const clearGuest = () => write(GUEST, null)

/**
 * Takes over the progress that earlier versions of the app left in this browser. Right after an update that is all there is.
 * Later it comes from a page that is still open from before. Then only what it could not send yet counts, because it may have dropped what it did not know.
 */
export const takeOver = (id: string) => {
  const k = keys(id)
  for (let app = 1; app < APP; app++) {
    const was = progressKeys(id, app), old = parseState(read(was.state)), only = read(k.state) === null
    if (old && (only || read(was.dirty))) {
      /* Settings carry no date. They come from the one that heard from the server last: usually the updated app, after a rollback the older one. */
      const later = Number(read(was.rev) ?? 0) > Number(read(k.rev) ?? 0)
      write(k.state, JSON.stringify(only ? old : later ? mergeStates(old, saved(k.state)) : mergeStates(saved(k.state), old)))
      /* How it compares with the server is not known. With 0, whatever the server has is combined with it. */
      if (only) write(k.rev, '0')
      if (read(was.dirty)) write(k.dirty, '1')
    }
    for (const name of Object.values(was)) write(name, null)
  }
}

/** Whether an older version of the app left something here that the server does not have. */
const olderWork = (id: string): boolean => Array.from({ length: APP - 1 }, (_, i) => progressKeys(id, i + 1)).some((was) => read(was.dirty) && read(was.state))

/** Puts what the server sent next to what this browser has, keeping both. */
export const settle = (a: SignedIn, extra?: State | null) => {
  const k = keys(a.user.id)
  takeOver(a.user.id)
  const server = parseState(a.state)
  const local = read(k.dirty) ? parseState(read(k.state)) : null
  let state = server ?? local ?? freshState()
  if (server && local) state = mergeStates(local, server)
  if (extra) state = mergeStates(extra, state)
  write(k.state, JSON.stringify(state))
  write(k.rev, String(a.rev))
  write(k.dirty, extra || local ? '1' : null)
  remember(a.user)
  if (a.bankVersion !== undefined && a.bankVersion !== null && a.bankVersion !== '') serverBankVersion = String(a.bankVersion)
  settledUser = { id: a.user.id, at: Date.now(), state }
}

/* ---------- The activity log ---------- */

type Data = Record<string, string | number | boolean | undefined>
export type Track = (type: string, data?: Data) => void
export const TrackContext = createContext<Track>(() => {})
export const useTrack = (): Track => useContext(TrackContext)

export const readQueue = (k: string): Queued[] => {
  const cached = queueCache.get(k)
  if (cached) return cached
  let arr: Queued[] = []
  try { const v = JSON.parse(read(k) ?? '[]'); if (Array.isArray(v)) arr = v } catch { arr = [] }
  queueCache.set(k, arr)
  return arr
}
const writeQueue = (k: string, rows: Queued[]) => { queueCache.set(k, rows); write(k, JSON.stringify(rows)) }
export const dropQueueCache = (k?: string) => { if (k) queueCache.delete(k); else queueCache.clear() }

/** Combined leaving budget stays under the browser's 64 KiB aggregate keepalive limit alongside instructor `learn` (24 KiB). */
const SYNC_KEEPALIVE_MAX = 36_000
const LEAVING_EVENTS = 30
/** Drains pending sync work, stopping immediately if a flush makes no progress (offline or 5xx) instead of looping 20 retries. */
export const drainSync = async (isBusy: () => boolean, pending: () => number, run: () => Promise<boolean>, pauseMs = 200): Promise<void> => {
  for (let i = 0; i < 20 && (isBusy() || pending() > 0); i++) {
    if (isBusy()) { await new Promise((r) => setTimeout(r, pauseMs)); continue }
    const before = pending()
    const ok = await run()
    if (!ok && pending() >= before) break
  }
}

/* ---------- Progress that follows the account ---------- */

/** `failed`: the server had a problem. The app tries again by itself. `old`: a newer version of the app saved progress since this page was opened. */
export type SyncStatus = 'saved' | 'saving' | 'offline' | 'failed' | 'old'
const trouble = (e: unknown): SyncStatus => { const { status } = e as ApiError; return status === 0 ? 'offline' : status === 426 ? 'old' : 'failed' }
type Update = State | ((s: State) => State)

/**
 * State that lives in this browser first and on the server a moment later.
 * Everything keeps working offline. Changes and log entries wait in the browser until they can be sent.
 */
export const useAccountState = (user: Account, onSignedOut: () => void) => {
  const k = keys(user.id)
  const [state, set] = useState<State>(() => {
    speakFor(user.id)
    if (settledUser && settledUser.id === user.id && Date.now() - settledUser.at < SETTLED_MS) return settledUser.state
    takeOver(user.id)
    /* Nothing is saved here, so there is nothing to send either. What the server has comes with the first reply. */
    if (read(k.state) === null) write(k.dirty, null)
    return saved(k.state)
  })
  const [status, setStatus] = useState<SyncStatus>('saved')
  const latest = useRef(state)
  const usedSettled = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const queueTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const queueDirty = useRef(false)
  const busy = useRef(false)
  const lastPull = useRef(0)
  const lastLeave = useRef(0)
  /** The server said that this page is from before an update. Only a reload helps. */
  const outdated = useRef(false)
  const out = useRef(onSignedOut)
  out.current = onSignedOut

  const persistQueue = useCallback(() => {
    clearTimeout(queueTimer.current)
    if (!queueDirty.current) return
    queueDirty.current = false
    const cached = queueCache.get(k.events)
    if (cached) write(k.events, JSON.stringify(cached))
  }, [k.events])

  const adopt = useCallback((s: State, rev: number, dirty: boolean) => {
    latest.current = s
    write(k.state, JSON.stringify(s)); write(k.rev, String(rev)); write(k.dirty, dirty ? '1' : null)
    set(s)
  }, [k.state, k.rev, k.dirty])

  const flush = useCallback(async (leaving = false): Promise<boolean> => {
    clearTimeout(timer.current)
    persistQueue()
    if (busy.current && !leaving) { timer.current = setTimeout(() => void flush(), 400); return false }
    const events = readQueue(k.events).slice(0, leaving ? LEAVING_EVENTS : 150)
    const dirty = !!read(k.dirty)
    if (!dirty && !events.length) { setStatus('saved'); return true }
    const sent = latest.current
    const body = { events, ...(dirty ? { rev: Number(read(k.rev) ?? 0), state: sent } : {}) }
    busy.current = true
    let again: number | null = null, ok = false
    const gone = new Set(events.map((e) => e.id))
    const clearSent = () => {
      clearTimeout(queueTimer.current); queueDirty.current = false
      writeQueue(k.events, readQueue(k.events).filter((e) => !gone.has(e.id)))
    }
    try {
      const r = await api<{ rev: number }>('sync', body, leaving ? SYNC_KEEPALIVE_MAX : false)
      clearSent()
      outdated.current = false
      if (dirty) { write(k.rev, String(r.rev)); if (latest.current === sent) write(k.dirty, null) }
      setStatus('saved')
      ok = true
      if (read(k.dirty) || readQueue(k.events).length) again = 300
    } catch (e) {
      const err = e as ApiError
      if (err.status === 401) { out.current(); return false }
      if (err.status === 409) {
        clearSent()
        const theirs = parseState(err.body.state)
        adopt(theirs ? mergeStates(latest.current, theirs) : latest.current, Number(err.body.rev), true)
        ok = true
        again = 50
      } else { outdated.current = err.status === 426; setStatus(trouble(err)); again = err.status === 0 || err.status >= 429 ? 20_000 : 120_000 }
    } finally { busy.current = false }
    if (again !== null) timer.current = setTimeout(() => void flush(), again)
    return ok
  }, [adopt, k.dirty, k.events, k.rev, persistQueue])

  const soon = useCallback((ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(() => void flush(), ms) }, [flush])

  const setState = useCallback((u: Update) => {
    const next = typeof u === 'function' ? u(latest.current) : u
    if (next === latest.current) return
    latest.current = next
    write(k.state, JSON.stringify(next)); write(k.dirty, '1')
    set(next); setStatus((s) => (s === 'saved' ? 'saving' : s)); soon(1200)
  }, [k.state, k.dirty, soon])

  const track = useCallback<Track>((type, data = {}) => {
    const cur = readQueue(k.events)
    const entry: Queued = { id: crypto.randomUUID(), at: new Date().toISOString(), type, data }
    const next = cur.length >= 2000 ? [...cur.slice(-1999), entry] : [...cur, entry]
    queueCache.set(k.events, next)
    if (next.length <= 50) { clearTimeout(queueTimer.current); queueDirty.current = false; write(k.events, JSON.stringify(next)) }
    else { queueDirty.current = true; clearTimeout(queueTimer.current); queueTimer.current = setTimeout(persistQueue, 150) }
    soon(1500)
  }, [k.events, persistQueue, soon])

  const pull = useCallback(async () => {
    lastPull.current = Date.now()
    try {
      const r = await api<SignedIn>('me')
      if (r.user.id !== user.id) { out.current(); return }
      /* Without a saved copy the number says nothing about what is on screen. */
      const mine = read(k.state) === null ? -1 : Number(read(k.rev) ?? 0)
      const theirs = parseState(r.state)
      /* A slow reply can be from before the last save. Then it is older than what is on screen. */
      if (r.rev > mine && theirs) {
        if (read(k.dirty)) adopt(mergeStates(latest.current, theirs), r.rev, true)
        else adopt(theirs, r.rev, false)
      }
      soon(50)
    } catch (e) { if ((e as ApiError).status === 401) out.current(); else setStatus(trouble(e)) }
  }, [adopt, k.dirty, k.rev, k.state, soon, user.id])

  useEffect(() => { speakFor(user.id); return () => speakFor(null) }, [user.id])
  useEffect(() => {
    if (usedSettled.current || (settledUser && settledUser.id === user.id && Date.now() - settledUser.at < SETTLED_MS)) {
      usedSettled.current = true
      settledUser = null
      lastPull.current = Date.now()
      if (read(k.dirty) || readQueue(k.events).length) soon(50)
    } else void pull()
    const leave = () => {
      const now = Date.now()
      if (now - lastLeave.current < 500) return
      lastLeave.current = now
      persistQueue()
      void flush(true)
    }
    const seen = () => { if (document.visibilityState === 'hidden') leave(); else if (Date.now() - lastPull.current > 20_000) void pull() }
    const online = () => soon(50)
    const other = (e: StorageEvent) => {
      /* Another tab on the same account saved something. */
      if (e.key === k.state && e.newValue) { latest.current = saved(k.state); set(latest.current) }
      if (e.key === k.events || e.key === null) queueCache.delete(k.events)
      /* Someone logged in or out in another tab. The server knows whether this one may go on. */
      if (e.key === WHO) void pull()
    }
    document.addEventListener('visibilitychange', seen); addEventListener('pagehide', leave); addEventListener('online', online); addEventListener('storage', other)
    return () => {
      persistQueue(); clearTimeout(timer.current); clearTimeout(queueTimer.current)
      document.removeEventListener('visibilitychange', seen); removeEventListener('pagehide', leave); removeEventListener('online', online); removeEventListener('storage', other)
    }
  }, [flush, k.dirty, k.events, k.state, persistQueue, pull, soon, user.id])

  /** Sends everything now. Used before logging out. Says what is in the way when it does not work. */
  const finish = useCallback(async (): Promise<'saved' | 'offline' | 'old'> => {
    persistQueue()
    /* A page that is still open from before an update keeps its work under other names. Logging out here would delete it. */
    if (olderWork(user.id)) { takeOver(user.id); latest.current = saved(k.state); set(latest.current) }
    await drainSync(() => busy.current, () => (read(k.dirty) ? 1 : 0) + readQueue(k.events).length, () => flush())
    clearTimeout(timer.current)
    return !read(k.dirty) ? 'saved' : outdated.current ? 'old' : 'offline'
  }, [flush, k.dirty, k.events, k.state, persistQueue, user.id])

  /** Clears the activity log on the server and drops any unsent local log entries for this user. */
  const clearLog = useCallback(async () => {
    clearTimeout(timer.current); clearTimeout(queueTimer.current)
    for (let i = 0; i < 25 && busy.current; i++) await new Promise((r) => setTimeout(r, 100))
    try {
      await api('clear-log', {})
      queueDirty.current = false
      writeQueue(k.events, [])
    } catch (e) {
      if (queueDirty.current) persistQueue()
      throw e
    } finally {
      if (read(k.dirty)) soon(1200)
    }
  }, [k.dirty, k.events, persistQueue, soon])

  return { state, setState, track, status, finish, clearLog }
}

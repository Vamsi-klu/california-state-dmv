import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { freshState, load, parseState } from './engine'
import type { State } from './engine'
import { mergeStates } from './merge'

export interface Account { id: string; username: string }
export interface SignedIn { user: Account; state: unknown; rev: number; recoveryCode?: string }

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
/** A request that gets no answer for this long is given up, so the next one can go. */
const PATIENCE = 20_000

export const api = async <T,>(path: string, body?: unknown, keepalive = false): Promise<T> => {
  let res: Response
  /* Safari before version 16 has no such timer and just waits. */
  const who: Record<string, string> = speaker ? { 'x-user': speaker } : {}, signal = AbortSignal.timeout?.(PATIENCE)
  try {
    res = await fetch(`/api/${path}`, body === undefined ? { cache: 'no-store', headers: who, signal } : { method: 'POST', headers: { 'content-type': 'application/json', ...who }, body: JSON.stringify(body), keepalive, signal })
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
export const read = (k: string): string | null => { const m = memory.get(k); if (m !== undefined) return m; try { return localStorage.getItem(k) } catch { return null } }
export const write = (k: string, v: string | null) => {
  memory.delete(k)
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
export const keys = (id: string) => ({
  state: `trip:${id}:state`, rev: `trip:${id}:rev`, dirty: `trip:${id}:dirty`, events: `trip:${id}:events`,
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
/** After logging out nothing stays in this browser. */
export const forgetDevice = (id: string) => { for (const k of [...names(`trip:${id}:`), BANK_KEY]) write(k, null); remember(null) }

export const guestProgress = (): State | null => {
  const s = parseState(read(GUEST))
  return s && (Object.keys(s.concepts).length > 0 || s.reason || s.testDate) ? s : null
}
export const clearGuest = () => write(GUEST, null)

/** Puts what the server sent next to what this browser has, keeping both. */
export const settle = (a: SignedIn, extra?: State | null) => {
  const k = keys(a.user.id)
  const server = parseState(a.state)
  const local = read(k.dirty) ? parseState(read(k.state)) : null
  let state = server ?? local ?? freshState()
  if (server && local) state = mergeStates(local, server)
  if (extra) state = mergeStates(extra, state)
  write(k.state, JSON.stringify(state))
  write(k.rev, String(a.rev))
  write(k.dirty, extra || local ? '1' : null)
  remember(a.user)
}

/* ---------- The activity log ---------- */

type Data = Record<string, string | number | boolean | undefined>
export type Track = (type: string, data?: Data) => void
export const TrackContext = createContext<Track>(() => {})
export const useTrack = (): Track => useContext(TrackContext)

interface Queued { id: string; at: string; type: string; data: Data }
const readQueue = (k: string): Queued[] => { try { const v = JSON.parse(read(k) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }

/* ---------- Progress that follows the account ---------- */

/** `failed`: the server had a problem. The app tries again by itself. */
export type SyncStatus = 'saved' | 'saving' | 'offline' | 'failed'
const trouble = (e: unknown): SyncStatus => ((e as ApiError).status === 0 ? 'offline' : 'failed')
type Update = State | ((s: State) => State)

/**
 * State that lives in this browser first and on the server a moment later.
 * Everything keeps working offline. Changes and log entries wait in the browser until they can be sent.
 */
export const useAccountState = (user: Account, onSignedOut: () => void) => {
  const k = keys(user.id)
  const [state, set] = useState<State>(() => {
    speakFor(user.id)
    /* Nothing is saved here, so there is nothing to send either. What the server has comes with the first reply. */
    if (read(k.state) === null) write(k.dirty, null)
    return saved(k.state)
  })
  const [status, setStatus] = useState<SyncStatus>('saved')
  const latest = useRef(state)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const busy = useRef(false)
  const lastPull = useRef(0)
  const out = useRef(onSignedOut)
  out.current = onSignedOut

  const adopt = useCallback((s: State, rev: number, dirty: boolean) => {
    latest.current = s
    write(k.state, JSON.stringify(s)); write(k.rev, String(rev)); write(k.dirty, dirty ? '1' : null)
    set(s)
  }, [k.state, k.rev, k.dirty])

  const flush = useCallback(async (leaving = false) => {
    clearTimeout(timer.current)
    if (busy.current && !leaving) { timer.current = setTimeout(() => void flush(), 400); return }
    const events = readQueue(k.events).slice(0, 150)
    const dirty = !!read(k.dirty)
    if (!dirty && !events.length) { setStatus('saved'); return }
    const sent = latest.current
    const body = { events, ...(dirty ? { rev: Number(read(k.rev) ?? 0), state: sent } : {}) }
    busy.current = true
    let again: number | null = null
    const gone = new Set(events.map((e) => e.id))
    const clearSent = () => write(k.events, JSON.stringify(readQueue(k.events).filter((e) => !gone.has(e.id))))
    try {
      const r = await api<{ rev: number }>('sync', body, leaving && JSON.stringify(body).length < 55_000)
      clearSent()
      if (dirty) { write(k.rev, String(r.rev)); if (latest.current === sent) write(k.dirty, null) }
      setStatus('saved')
      if (read(k.dirty) || readQueue(k.events).length) again = 300
    } catch (e) {
      const err = e as ApiError
      if (err.status === 401) { out.current(); return }
      if (err.status === 409) {
        clearSent()
        const theirs = parseState(err.body.state)
        adopt(theirs ? mergeStates(latest.current, theirs) : latest.current, Number(err.body.rev), true)
        again = 50
      } else { setStatus(trouble(err)); again = err.status === 0 || err.status >= 429 ? 20_000 : 120_000 }
    } finally { busy.current = false }
    if (again !== null) timer.current = setTimeout(() => void flush(), again)
  }, [adopt, k.dirty, k.events, k.rev])

  const soon = useCallback((ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(() => void flush(), ms) }, [flush])

  const setState = useCallback((u: Update) => {
    const next = typeof u === 'function' ? u(latest.current) : u
    if (next === latest.current) return
    latest.current = next
    write(k.state, JSON.stringify(next)); write(k.dirty, '1')
    set(next); setStatus((s) => (s === 'offline' || s === 'failed' ? s : 'saving')); soon(1200)
  }, [k.state, k.dirty, soon])

  const track = useCallback<Track>((type, data = {}) => {
    const all = readQueue(k.events)
    all.push({ id: crypto.randomUUID(), at: new Date().toISOString(), type, data })
    write(k.events, JSON.stringify(all.slice(-2000)))
    soon(1500)
  }, [k.events, soon])

  const pull = useCallback(async () => {
    lastPull.current = Date.now()
    try {
      const r = await api<SignedIn>('me')
      if (r.user.id !== user.id) { out.current(); return }
      /* Without a saved copy the number says nothing about what is on screen. */
      const mine = read(k.state) === null ? -1 : Number(read(k.rev) ?? 0)
      const theirs = parseState(r.state)
      if (r.rev !== mine && theirs) {
        if (read(k.dirty)) adopt(mergeStates(latest.current, theirs), r.rev, true)
        else adopt(theirs, r.rev, false)
      }
      soon(50)
    } catch (e) { if ((e as ApiError).status === 401) out.current(); else setStatus(trouble(e)) }
  }, [adopt, k.dirty, k.rev, k.state, soon, user.id])

  useEffect(() => { speakFor(user.id); return () => speakFor(null) }, [user.id])
  useEffect(() => {
    void pull()
    const seen = () => { if (document.visibilityState === 'hidden') void flush(true); else if (Date.now() - lastPull.current > 20_000) void pull() }
    const online = () => soon(50)
    const other = (e: StorageEvent) => {
      /* Another tab on the same account saved something. */
      if (e.key === k.state && e.newValue) { latest.current = saved(k.state); set(latest.current) }
      /* Someone logged in or out in another tab. The server knows whether this one may go on. */
      if (e.key === WHO) void pull()
    }
    document.addEventListener('visibilitychange', seen); addEventListener('online', online); addEventListener('storage', other)
    return () => { clearTimeout(timer.current); document.removeEventListener('visibilitychange', seen); removeEventListener('online', online); removeEventListener('storage', other) }
  }, [flush, k.state, pull, soon])

  /** Sends everything now. Used before logging out. */
  const finish = useCallback(async () => {
    for (let i = 0; i < 20 && (busy.current || read(k.dirty) || readQueue(k.events).length); i++) { if (busy.current) await new Promise((r) => setTimeout(r, 200)); else await flush() }
    clearTimeout(timer.current)
    return !read(k.dirty)
  }, [flush, k.dirty, k.events])

  return { state, setState, track, status, finish }
}

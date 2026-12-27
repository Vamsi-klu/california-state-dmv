import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { strictTls } from '../server/db'
import { matchHeaders } from '../server/local'
import type { HeaderRule } from '../server/local'
import { api, BANK_KEY, forgetDevice, keys, names, read, remember, remembered, saved, settle, speakFor, takeOver, write } from '../src/lib/account'
import { freshState } from '../src/lib/engine'
import { APP } from '../src/lib/version'

afterEach(() => { vi.unstubAllGlobals() })
const answer = (body: string, status: number, type: string) => vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'content-type': type } }))

describe('errors from the server', () => {
  it('passes on what our own server says', async () => {
    answer('{"error":"Log in to continue.","code":"signed_out"}', 401, 'application/json')
    await expect(api('me')).rejects.toMatchObject({ status: 401, message: 'Log in to continue.' })
  })
  it('hands over newer progress from another device, which comes without a message', async () => {
    answer('{"code":"behind","rev":7,"state":{"v":2}}', 409, 'application/json')
    await expect(api('sync', {})).rejects.toMatchObject({ status: 409, body: { rev: 7, state: { v: 2 } } })
  })
  it('treats a page from Vercel in front of the app as busy, so progress is sent again and nobody is logged out', async () => {
    for (const status of [200, 401, 403, 429, 502]) {
      answer('<!DOCTYPE html><title>Vercel Security Checkpoint</title>', status, 'text/html')
      await expect(api('sync', {})).rejects.toMatchObject({ status: 503, message: 'The site is busy. Try again in a minute.' })
    }
  })
})

describe('requests', () => {
  it('say who the page belongs to, so an old tab cannot mix up two people', async () => {
    const seen: (string | undefined)[] = []
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => { seen.push((o.headers as Record<string, string>)['x-user']); return new Response('{}', { headers: { 'content-type': 'application/json' } }) })
    await api('me')
    speakFor('someone')
    await api('me'); await api('sync', {})
    speakFor(null)
    await api('login', {})
    expect(seen).toEqual([undefined, 'someone', 'someone', undefined])
  })
  it('say which version of the app asks, so the server can tell a page from before an update', async () => {
    const seen: (string | undefined)[] = []
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => { seen.push((o.headers as Record<string, string>)['x-app']); return new Response('{}', { headers: { 'content-type': 'application/json' } }) })
    await api('me'); await api('sync', {})
    expect(seen).toEqual([String(APP), String(APP)])
  })
  it('give up on a server that never answers, and work in browsers without that timer', async () => {
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => { if (o.signal) throw new DOMException('too slow', 'TimeoutError'); return new Response('{"ok":true}') })
    await expect(api('me')).rejects.toMatchObject({ status: 0, message: 'The site takes too long to answer. Try again in a minute.' })
    vi.stubGlobal('AbortSignal', {})
    await expect(api('me')).resolves.toEqual({ ok: true })
  })
})

describe('what this browser remembers', () => {
  /** A browser's storage. `room` says whether it still takes anything. */
  const storage = (room = { free: true }) => {
    const m: Record<string, string> = {}
    const s = Object.create({
      getItem: (k: string) => m[k] ?? null, removeItem: (k: string) => { delete m[k]; delete s[k] },
      setItem: (k: string, v: string) => { if (!room.free) throw new DOMException('full', 'QuotaExceededError'); m[k] = v; s[k] = v },
    }) as Record<string, string>
    vi.stubGlobal('localStorage', s)
    return m
  }
  const ana = { id: '11111111-0000-4000-8000-000000000000', username: 'ana' }, k = keys(ana.id)
  const theirs = { ...freshState(), met: true, sound: false }

  it('starts from the progress on the server, also when nothing can be stored', () => {
    for (const free of [true, false]) {
      const m = storage({ free })
      settle({ user: ana, state: theirs, rev: 4 } as never)
      expect(Object.keys(m).length > 0).toBe(free)
      expect(saved(k.state)).toMatchObject({ met: true, sound: false })
      expect(read(k.rev)).toBe('4'); expect(read(k.dirty)).toBeNull()
      expect(remembered()).toEqual(ana)
      forgetDevice(ana.id)
    }
  })
  /** What an older version of the app keeps under its own names. */
  const older = (state: object, more: Record<string, string> = {}) => { for (const [name, v] of Object.entries({ state: JSON.stringify(state), ...more })) write(`trip:${ana.id}:${name}`, v) }
  const knows = (...rules: string[]) => ({ ...freshState(), concepts: Object.fromEntries(rules.map((id) => [id, { seen: 1, right: 1, streak: 1, lastRight: true, needsLesson: false, studied: true }])) })
  const known = () => Object.keys(saved(k.state).concepts).sort()
  it('goes on with the progress from before an update', () => {
    const m = storage()
    older(knows('s-stop'), { rev: '7', dirty: '1' })
    takeOver(ana.id)
    /* It cannot tell what the server has by now, so that gets combined with it. */
    expect(known()).toEqual(['s-stop']); expect(read(k.rev)).toBe('0'); expect(read(k.dirty)).toBe('1')
    expect(Object.keys(m).sort()).toEqual([k.dirty, k.rev, k.state].sort())
  })
  it('keeps what only the updated app knows when a page from before is still open', () => {
    storage()
    write(k.state, JSON.stringify(knows('s-stop', 'a-flee'))); write(k.rev, '9')
    /* The old page asked the server, dropped the rule it does not know, and kept the rest under the same number. */
    older(knows('s-stop'), { rev: '9' })
    takeOver(ana.id)
    expect(known()).toEqual(['a-flee', 's-stop']); expect(read(k.rev)).toBe('9'); expect(read(k.dirty)).toBeNull()
    /* What it could not send is added. */
    older(knows('s-stop', 'l-hov'), { rev: '9', dirty: '1' })
    takeOver(ana.id)
    expect(known()).toEqual(['a-flee', 'l-hov', 's-stop']); expect(read(k.dirty)).toBe('1')
    expect(read(`trip:${ana.id}:state`)).toBeNull()
  })
  it('takes settings from the page that heard from the server last', () => {
    storage()
    const goes = (reason: string, ...ids: string[]) => ({ ...knows(...ids), reason })
    /* The page was left open during the update, and the updated app saved later. */
    write(k.state, JSON.stringify(goes('Big Basin', 'a-flee'))); write(k.rev, '9')
    older(goes('Muir Woods', 's-stop'), { rev: '7', dirty: '1' })
    takeOver(ana.id)
    expect(saved(k.state).reason).toBe('Big Basin'); expect(known()).toEqual(['a-flee', 's-stop'])
    /* The update was taken back for a while. Then the older app is the one that saved later. */
    older(goes('Mount Diablo', 'l-hov'), { rev: '10', dirty: '1' })
    takeOver(ana.id)
    expect(saved(k.state).reason).toBe('Mount Diablo'); expect(known()).toEqual(['a-flee', 'l-hov', 's-stop'])
  })
  it('adds the unsent work of an older page when someone logs in', () => {
    storage()
    older(knows('l-hov'), { rev: '2', dirty: '1' })
    settle({ user: ana, state: knows('a-flee'), rev: 5 } as never)
    expect(known()).toEqual(['a-flee', 'l-hov']); expect(read(k.rev)).toBe('5'); expect(read(k.dirty)).toBe('1')
    forgetDevice(ana.id)
  })
  it('never leaves an older version behind when it runs full', () => {
    const room = { free: true }, m = storage(room)
    write('a', 'old'); room.free = false; write('a', 'new')
    expect(m.a).toBeUndefined()
    expect(read('a')).toBe('new')
    room.free = true; write('a', 'newer')
    expect(m.a).toBe('newer'); expect(read('a')).toBe('newer')
    write('a', null); expect(read('a')).toBeNull()
  })
  it('works when storage is switched off altogether', () => {
    const no = () => { throw new DOMException('off', 'SecurityError') }
    vi.stubGlobal('localStorage', new Proxy({}, { get: no, ownKeys: no }))
    write('trip:x:a', '1')
    expect(read('trip:x:a')).toBe('1'); expect(names('trip:x:')).toEqual(['trip:x:a'])
    write('trip:x:a', null)
    expect(read('trip:x:a')).toBeNull(); expect(read('other')).toBeNull(); expect(names('trip:')).toEqual([])
  })
  it('keeps nothing of someone who logs out, and leaves others alone', () => {
    const m = storage()
    remember(ana)
    for (const x of [k.state, k.events, k.mind, `${k.signals}visit-1`, `${k.signals}visit-2`, BANK_KEY]) write(x, 'x')
    write('trip:other:state', 'x'); write('unrelated', 'x')
    forgetDevice(ana.id)
    expect(Object.keys(m).sort()).toEqual([BANK_KEY, 'trip:other:state', 'unrelated'])
  })
})

describe('database link', () => {
  it('always checks the certificate', () => {
    expect(strictTls('postgresql://u:p@h/d?sslmode=require')).toBe('postgresql://u:p@h/d?sslmode=verify-full')
    expect(strictTls('postgresql://u:p@h/d?channel_binding=require&sslmode=require')).toBe('postgresql://u:p@h/d?channel_binding=require&sslmode=verify-full')
    expect(strictTls('postgresql://u:p@h/d?sslmode=verify-full')).toBe('postgresql://u:p@h/d?sslmode=verify-full')
    expect(strictTls('postgresql://u:p@localhost/d')).toBe('postgresql://u:p@localhost/d')
  })
})

describe('vercel header source matching', () => {
  const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers as HeaderRule[]

  it('applies immutable caching only to hashed assets and never to HTML or API routes', () => {
    expect(matchHeaders(rules, '/assets/index-F6VYcNbh.js')['Cache-Control']).toBe('public, max-age=31536000, immutable')
    expect(matchHeaders(rules, '/assets/overpass-latin.woff2')['Cache-Control']).toBe('public, max-age=31536000, immutable')
    for (const p of ['/theme.js', '/manifest.webmanifest', '/icon.svg', '/icon-180.png', '/icon-192.png', '/icon-512.png'])
      expect(matchHeaders(rules, p)['Cache-Control'], p).toBe('public, max-age=3600, stale-while-revalidate=86400')
    for (const p of ['/', '/index.html', '/api/me', '/api/bank', '/themexjs']) {
      const h = matchHeaders(rules, p)
      expect(h['Cache-Control'], p).toBeUndefined()
      expect(h['X-Content-Type-Options'], p).toBe('nosniff')
      expect(h['Content-Security-Policy'], p).toContain("default-src 'self'")
    }
  })
})

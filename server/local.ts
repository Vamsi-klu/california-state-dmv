import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { BANK } from '../bank/index.ts'
import { handle } from './app.js'
import { setDb } from './db.js'
import type { Db } from './db.js'
import { seedBank } from './seed.js'

const CACHE = 'node_modules/.cache/permit-trip'
/** Where the prepared copy is kept. A change to the tables, the bank or PGlite makes a new one. */
const copyName = () => `${createHash('sha256').update([readFileSync('server/schema.sql', 'utf8'), BANK.version, readFileSync('node_modules/@electric-sql/pglite/package.json', 'utf8')].join()).digest('hex').slice(0, 16)}.tar`
export const hasCopy = () => existsSync(`${CACHE}/${copyName()}`)

/**
 * An in-memory Postgres, so the app runs without any setup. Everything is gone when the server stops.
 * Setting up an empty Postgres takes many seconds, so a copy with the tables and the question bank is kept on disk.
 */
export const memoryDb = async (): Promise<Db> => {
  const { PGlite } = await import('@electric-sql/pglite')
  const name = copyName()
  const file = `${CACHE}/${name}`
  if (existsSync(file)) {
    const lite = new PGlite({ loadDataDir: new Blob([readFileSync(file)]) })
    await lite.waitReady
    return lite as unknown as Db
  }
  const lite = new PGlite()
  await lite.exec(readFileSync('server/schema.sql', 'utf8'))
  await seedBank(lite, BANK)
  try {
    mkdirSync(CACHE, { recursive: true })
    const part = `${CACHE}/${randomUUID()}.part`
    writeFileSync(part, Buffer.from(await (await lite.dumpDataDir('none')).arrayBuffer()))
    /* Renaming is all or nothing, so nobody reads half a copy. Then older copies can go. */
    renameSync(part, file)
    for (const f of readdirSync(CACHE)) if (f !== name) rmSync(`${CACHE}/${f}`, { force: true })
  } catch { /* no copy this time: the next start is slow again */ }
  return lite as unknown as Db
}

const toRequest = async (req: IncomingMessage): Promise<Request> => {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
  /* On Vercel the platform sets this. Here a test may choose its own address, so tests do not slow each other down. */
  headers.set('x-real-ip', String(req.headers['x-test-ip'] ?? req.socket.remoteAddress ?? 'local'))
  return new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined })
}

export interface HeaderRule { source: string; headers: { key: string; value: string }[] }

/** Converts a Vercel header `source` pattern into an exact pathname regexp. */
const sourcePattern = (source: string) => new RegExp(`^${source.replace(/\.(?![*+?])/g, '\\.')}$`)

/** Returns the headers from `vercel.json` whose `source` matches `pathname`, later rules winning per header name. */
export const matchHeaders = (rules: HeaderRule[], pathname: string): Record<string, string> => {
  const out: Record<string, string> = {}
  const keys = new Map<string, string>()
  for (const r of rules) {
    if (!sourcePattern(r.source).test(pathname)) continue
    for (const h of r.headers) {
      const low = h.key.toLowerCase()
      const prev = keys.get(low)
      if (prev && prev !== h.key) delete out[prev]
      keys.set(low, h.key)
      out[h.key] = h.value
    }
  }
  return out
}

/** Serves /api from `vite dev` and `vite preview`. The preview also gets the production security headers and an empty file for Vercel's page counter, so what would be counted stays in window.vaq. */
export const localApi = (): Plugin => {
  let ready: Promise<void> | undefined
  const start = () => (ready ??= process.env.DATABASE_URL ? Promise.resolve() : memoryDb().then(setDb))
  const api = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/')) return next()
    await start()
    let asked: Request
    /* A browser that went away while sending waits for no answer, and must not take the server with it. */
    try { asked = await toRequest(req) } catch { return void res.destroy() }
    const out = await handle(asked)
    res.statusCode = out.status
    out.headers.forEach((v, k) => res.setHeader(k, v))
    res.end(Buffer.from(await out.arrayBuffer()))
  }
  return {
    name: 'local-api',
    configureServer(s) { s.middlewares.use(api) },
    configurePreviewServer(s) {
      const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers as HeaderRule[]
      const compiled = rules.map((r) => ({ re: sourcePattern(r.source), headers: r.headers }))
      s.middlewares.use((req, res, next) => {
        const path = new URL(req.url ?? '/', 'http://local').pathname
        for (const r of compiled) if (r.re.test(path)) for (const h of r.headers) res.setHeader(h.key, h.value)
        next()
      })
      s.middlewares.use('/_vercel/insights/script.js', (_req, res) => { res.setHeader('Content-Type', 'text/javascript'); res.end() })
      s.middlewares.use(api)
    },
  }
}

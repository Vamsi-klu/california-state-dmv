import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { handle } from './app.js'
import { setDb } from './db.js'
import type { Db } from './db.js'

/** An in-memory Postgres, so the app runs without any setup. Everything is gone when the server stops. */
export const memoryDb = async (schema = readFileSync('server/schema.sql', 'utf8')): Promise<Db> => {
  const { PGlite } = await import('@electric-sql/pglite')
  const lite = new PGlite()
  await lite.exec(schema)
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

/** Serves /api and the production security headers from `vite dev` and `vite preview`. */
export const localApi = (): Plugin => {
  let ready: Promise<void> | undefined
  const start = () => (ready ??= process.env.DATABASE_URL ? Promise.resolve() : memoryDb().then(setDb))
  const api = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/')) return next()
    await start()
    const out = await handle(await toRequest(req))
    res.statusCode = out.status
    out.headers.forEach((v, k) => res.setHeader(k, v))
    res.end(Buffer.from(await out.arrayBuffer()))
  }
  return {
    name: 'local-api',
    configureServer(s) { s.middlewares.use(api) },
    configurePreviewServer(s) {
      const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers as { headers: { key: string; value: string }[] }[]
      s.middlewares.use((_req, res, next) => { for (const r of rules) for (const h of r.headers) res.setHeader(h.key, h.value); next() })
      s.middlewares.use(api)
    },
  }
}

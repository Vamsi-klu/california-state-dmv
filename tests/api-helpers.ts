import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { afterAll, beforeAll, expect } from 'vitest'
import { BANK } from '../bank'
import { handle } from '../server/app'
import { setDb } from '../server/db'
import type { Db } from '../server/db'
import { memoryDb } from '../server/local'
import { seedBank } from '../server/seed'
import { APP } from '../src/lib/version'

/* Runs on an in-memory Postgres. Set TEST_DATABASE_URL to run the same tests on a real server. */
export let db: Db
let pool: pg.Pool | undefined
beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL
  if (url) {
    pool = new pg.Pool({ connectionString: url })
    const one = await pool.connect()
    try { await one.query(readFileSync('server/schema.sql', 'utf8')); await seedBank(one, BANK) } finally { one.release() }
    db = pool as unknown as Db
  } else db = await memoryDb()
  setDb(db)
})
afterAll(async () => { setDb(undefined); await pool?.end() })

export const HOST = 'permit.test'
export class Browser {
  cookie = ''
  constructor(readonly ip = randomUUID()) {}
  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await handle(new Request(`https://${HOST}/api/${path}`, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { host: HOST, 'x-real-ip': this.ip, 'x-app': String(APP), ...(method === 'POST' ? { origin: `https://${HOST}`, 'content-type': 'application/json' } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
    }))
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0]
    const text = await res.text()
    return { status: res.status, set, headers: res.headers, text, json: res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : undefined }
  }
  post(path: string, body: unknown = {}, headers?: Record<string, string>) { return this.send('POST', path, body, headers) }
  get(path: string, headers?: Record<string, string>) { return this.send('GET', path, undefined, headers) }
}
export const PASS = 'orange tractor seventeen'
export const name = () => `u${randomUUID().slice(0, 12)}`
export const join = async (username = name(), extra = {}) => { const b = new Browser(); const r = await b.post('signup', { username, password: PASS, ...extra }); expect(r.status, r.text).toBe(201); return { b, username, id: r.json.user.id as string, code: r.json.recoveryCode as string } }
export const ev = (type: string, data = {}, at = new Date().toISOString()) => ({ id: randomUUID(), at, type, data })

import { attachDatabasePool } from '@vercel/functions'
import pg from 'pg'

export interface Db { query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }> }

/** Always checks the database's certificate. Neon's link says "require", which a later pg release will treat as weaker. */
export const strictTls = (url: string) => url.replace(/([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/, '$1verify-full')

let db: Db | undefined

/** Local development and tests bring their own database. */
export const setDb = (d: Db | undefined) => { db = d }

export const getDb = (): Db => {
  if (db) return db
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const pool = new pg.Pool({ connectionString: strictTls(url), max: 5, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10_000 })
  pool.on('error', (e) => console.error(JSON.stringify({ at: 'pool', message: e.message })))
  attachDatabasePool(pool)
  db = pool as unknown as Db
  return db
}

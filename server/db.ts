import { attachDatabasePool } from '@vercel/functions'
import pg from 'pg'

export interface Db { query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }> }
/** What the two kinds of database offer for running several statements as one: PGlite, and a pool of connections. */
interface Whole extends Db { transaction?<T>(f: (db: Db) => Promise<T>): Promise<T>; connect(): Promise<Db & { release(): void }> }

/** Always checks the database's certificate. Neon's link says "require", which a later pg release will treat as weaker. */
export const strictTls = (url: string) => url.replace(/([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/, '$1verify-full')

let db: Db | undefined

/** Local development and tests bring their own database. */
export const setDb = (d: Db | undefined) => { db = d }

export const getDb = (): Db => {
  if (db) return db
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  /* query_timeout runs client-side in pg so Neon's transaction-mode PgBouncer (-pooler) never rejects a statement_timeout startup parameter. */
  const pool = new pg.Pool({ connectionString: strictTls(url), max: 5, connectionTimeoutMillis: 8000, idleTimeoutMillis: 60_000, query_timeout: 12_000 })
  pool.on('error', (e) => console.error(JSON.stringify({ at: 'pool', message: e.message })))
  attachDatabasePool(pool)
  db = pool as unknown as Db
  return db
}

/** Runs several statements as one: all of them count, or none. */
export const together = async <T>(f: (db: Db) => Promise<T>): Promise<T> => {
  const all = getDb() as Whole
  if (all.transaction) return all.transaction(f)
  const one = await all.connect()
  try {
    await one.query('begin')
    const out = await f(one)
    await one.query('commit')
    return out
  } catch (e) { await one.query('rollback').catch(() => {}); throw e } finally { one.release() }
}

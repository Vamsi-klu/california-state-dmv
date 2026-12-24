import { describe, expect, it } from 'vitest'
import { BANK } from '../bank'
import type { Bank } from '../bank/types'
import { setDb } from '../server/db'
import { seedBank } from '../server/seed'
import { Browser, db, join } from './api-helpers'

const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
/** What people get, and when it was written. */
const now = async () => { const { b } = await join(); return { bank: (await b.get('bank')).json as Bank, at: (await rows('select updated_at from bank_meta'))[0]?.updated_at } }
const empty = async () => { await db.query('delete from bank_topics'); await db.query('delete from bank_meta') }
/** The bank with one topic gone, one rule reworded and one new question. */
const changed = (version: string): Bank => ({
  version, topics: BANK.topics.slice(1),
  facts: BANK.facts.filter((f) => f.topic !== BANK.topics[0].id).map((f, i) => (i ? f : { ...f, say: 'Changed.', questions: [...f.questions, { ...f.questions[0], id: `${f.id}.99` }] })),
})

describe('filling the question bank', () => {
  it('gives people exactly what is in bank/, in the same order', async () => {
    await empty()
    expect(await seedBank(db, BANK)).toBe('updated')
    expect((await now()).bank).toEqual(JSON.parse(JSON.stringify(BANK)))
  })
  it('leaves everything alone when nothing changed', async () => {
    const before = await now()
    expect(await seedBank(db, BANK)).toBe('same')
    expect(await now()).toEqual(before)
  })
  it('replaces the whole bank when it changed, and can go back', async () => {
    const next = changed('next')
    expect(await seedBank(db, next)).toBe('updated')
    expect((await now()).bank).toEqual(JSON.parse(JSON.stringify(next)))
    expect(await rows('select 1 from bank_questions q left join bank_facts f on f.id = q.fact_id where f.id is null')).toEqual([])
    expect(await seedBank(db, BANK)).toBe('updated')
    expect((await now()).bank.version).toBe(BANK.version)
  })
  it('does not touch the live bank from a test build, and fills an empty one', async () => {
    const before = await now()
    expect(await seedBank(db, changed('preview'), true)).toBe('kept')
    expect(await now()).toEqual(before)
    expect(await seedBank(db, BANK, true)).toBe('same')
    await empty()
    expect(await seedBank(db, BANK, true)).toBe('updated')
    expect((await now()).bank.facts).toHaveLength(BANK.facts.length)
  })
  it('keeps the old bank when a new one is broken', async () => {
    const before = await now()
    const next = changed('broken')
    for (const bad of [{ ...next, facts: [...next.facts, next.facts[3]] }, { ...next, facts: [{ ...next.facts[0], topic: 'nowhere' }] }]) {
      await expect(seedBank(db, bad)).rejects.toThrow()
      expect(await now()).toEqual(before)
    }
    expect(await seedBank(db, BANK)).toBe('same')
  })
  it('asks for the lock before it looks, so two builds take turns', async () => {
    const steps: string[] = []
    const spy = { query: (t: string, p?: unknown[]) => { steps.push(t.trim().split('\n')[0]); return db.query(t, p) } }
    await seedBank(spy, BANK)
    expect(steps.map((s) => s.split(/[ (]/).slice(0, 2).join(' '))).toEqual(['begin', 'select pg_advisory_xact_lock', 'select version', 'commit'])
  })
})

describe('asking for the bank', () => {
  it('needs a login', async () => { expect((await new Browser().get('bank')).status).toBe(401) })
  it('sends it only when the browser does not have it yet', async () => {
    const { b } = await join()
    expect((await b.get(`bank?have=${BANK.version}`)).json).toEqual({ version: BANK.version, same: true })
    for (const q of ['', '?have=', '?have=old']) expect((await b.get(`bank${q}`)).json.facts, q).toHaveLength(BANK.facts.length)
  })
  it('says so when the tables are still empty', async () => {
    const { b } = await join()
    await empty()
    expect(await b.get('bank')).toMatchObject({ status: 503, json: { code: 'empty' } })
    await seedBank(db, BANK)
    expect((await b.get('bank')).status).toBe(200)
  })
  it('serves warm bank requests from cache and invalidates when re-seeded', async () => {
    const { b } = await join()
    let builds = 0
    const spy = {
      query: <T,>(sql: string, params?: unknown[]) => {
        if (sql.includes('from bank_questions')) builds++
        return db.query<T>(sql, params)
      },
    }
    setDb(spy)
    try {
      const first = await b.get('bank')
      const second = await b.get('bank')
      expect(first.status).toBe(200)
      expect(second.text).toBe(first.text)
      expect(builds).toBe(1)
      const next = changed('cached-next')
      await seedBank(db, next)
      const updated = await b.get('bank')
      expect(updated.json).toEqual(JSON.parse(JSON.stringify(next)))
      expect(builds).toBe(2)
    } finally {
      setDb(db)
      await seedBank(db, BANK)
    }
  })
  it('supports version alias, ETag 304, and uses a single SQL query on warm bank hit', async () => {
    const { b } = await join()
    const first = await b.get('bank')
    const etag = first.headers.get('etag')
    expect(etag).toBeTruthy()
    expect((await b.get(`bank?version=${BANK.version}`)).json).toEqual({ version: BANK.version, same: true })
    const notMod = await b.send('GET', 'bank', undefined, { 'if-none-match': etag! })
    expect(notMod.status).toBe(304)
    expect(notMod.text).toBe('')
    let queries = 0
    setDb({
      query: <T,>(sql: string, params?: unknown[]) => {
        queries++
        return db.query<T>(sql, params)
      },
    })
    try {
      /* First call on a new db instance warms bankCache (auth+meta + build = 2); subsequent calls use 1 query. */
      expect((await b.get('bank')).status).toBe(200)
      expect(queries).toBe(2)
      queries = 0
      expect((await b.get('bank')).status).toBe(200)
      expect(queries).toBe(1)
      queries = 0
      expect((await b.send('GET', 'bank', undefined, { 'if-none-match': etag! })).status).toBe(304)
      expect(queries).toBe(1)
    } finally { setDb(db) }
  })
})

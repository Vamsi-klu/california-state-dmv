import type { Bank } from '../bank/types.ts'

/** One connection, not a pool: the steps below share a transaction. */
interface Connection { query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }> }

/**
 * Copies the question bank into the database when it changed. People using the app see either all of the old
 * bank or all of the new one. With `onlyIfEmpty` it leaves a bank that is already there alone.
 */
export const seedBank = async (db: Connection, bank: Bank, onlyIfEmpty = false): Promise<'same' | 'kept' | 'updated'> => {
  await db.query('begin')
  try {
    /* Two builds at once take turns. */
    await db.query('select pg_advisory_xact_lock(7203645)')
    const now = (await db.query('select version from bank_meta')).rows[0] as { version: string } | undefined
    if (now && (now.version === bank.version || onlyIfEmpty)) {
      await db.query('commit')
      return now.version === bank.version ? 'same' : 'kept'
    }
    await db.query('delete from bank_topics')
    await db.query(
      `insert into bank_topics (id, sort, name, blurb)
       select t->>'id', n, t->>'name', t->>'blurb' from jsonb_array_elements($1::jsonb) with ordinality x(t, n)`, [JSON.stringify(bank.topics)])
    await db.query(
      `insert into bank_facts (id, topic_id, sort, say, asked_in, see, note, extra)
       select f->>'id', f->>'topic', n, f->>'say', array(select jsonb_array_elements_text(f->'from')), f->'see', f->>'note', coalesce((f->>'extra')::boolean, false)
       from jsonb_array_elements($1::jsonb) with ordinality x(f, n)`, [JSON.stringify(bank.facts)])
    await db.query(
      `insert into bank_questions (id, fact_id, sort, kind, prompt, body)
       select q->>'id', q->>'concept', n, q->>'kind', q->>'q', q from jsonb_array_elements($1::jsonb) with ordinality x(q, n)`, [JSON.stringify(bank.facts.flatMap((f) => f.questions))])
    await db.query('insert into bank_meta (version) values ($1) on conflict (only_row) do update set version = excluded.version, updated_at = now()', [bank.version])
    await db.query('commit')
    return 'updated'
  } catch (e) { await db.query('rollback'); throw e }
}

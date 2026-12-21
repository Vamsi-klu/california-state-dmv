// Creates the tables. Runs before every Vercel build and can be run again at any time.
import { readFileSync } from 'node:fs'
import pg from 'pg'

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
if (!url) {
  if (process.env.VERCEL_ENV === 'production') {
    console.error('DATABASE_URL is missing. Connect a Postgres database to this project before deploying to production.')
    process.exit(1)
  }
  console.log('No DATABASE_URL, so no tables were created. Login will not work in this build.')
  process.exit(0)
}
const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 15_000 })
await client.connect()
await client.query(readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8'))
await client.end()
console.log('Database tables are ready.')

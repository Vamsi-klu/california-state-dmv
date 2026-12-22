// Creates the tables. Runs before every Vercel build and can be run again at any time.
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { BANK } from '../bank/index.ts'
import { seedBank } from '../server/seed.ts'

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
if (!url) {
  if (process.env.VERCEL_ENV === 'production') {
    console.error('DATABASE_URL is missing. Connect a Postgres database to this project before deploying to production.')
    process.exit(1)
  }
  console.log('No DATABASE_URL, so no tables were created. Login will not work in this build.')
  process.exit(0)
}
// The same rule as strictTls in server/db.ts: always check the database's certificate.
const strict = url.replace(/([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/, '$1verify-full')
const client = new pg.Client({ connectionString: strict, connectionTimeoutMillis: 15_000 })
await client.connect()
const schema = readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8')
// Builds that run at the same time take turns. "create table if not exists" alone lets two of them clash.
await client.query(`begin; select pg_advisory_xact_lock(7203646);\n${schema}\ncommit;`)
// A test build could be connected to the live database, so only a production build may replace questions people are using.
const bank = await seedBank(client, BANK, process.env.VERCEL_ENV === 'preview')
await client.end()
console.log(`Database tables are ready. Question bank ${BANK.version}: ${bank}.`)

import { UUID, plain, sensibleTime } from './events.js'

/** Reads one value. Gives nothing when it is missing or makes no sense. */
type Read = (v: unknown) => unknown
interface Field {
  /** What the browser calls it (`Signal` in src/lib/signals.ts), and its column in `answer_signals`. */
  name: string
  column: string
  type: string
  read: Read
  /** A row without it is dropped. */
  must?: true
  /** Used when it is missing. */
  or?: unknown
}

const number = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : undefined)
const whole = (max: number): Read => (v) => { const n = number(v, 0, max); return n === undefined ? undefined : Math.round(n) }
const real = (min: number, max: number): Read => (v) => number(v, min, max)
const text = (max: number): Read => (v) => (typeof v === 'string' ? plain(v, max) : undefined)
const matching = (r: RegExp): Read => (v) => (typeof v === 'string' && r.test(v) ? v : undefined)
const oneOf = (...xs: string[]): Read => (v) => (xs.includes(v as string) ? v : undefined)
const yes: Read = (v) => (typeof v === 'boolean' ? v : undefined)

const ID = /^[\w.-]{1,60}$/
const WORD = /^[a-z][a-z0-9-]{0,23}$/
const DAY_MS = whole(86_400_000)
const RULES: Read = (v) => (Array.isArray(v) && v.length > 0 && v.length <= 8 && v.every((x) => typeof x === 'string' && ID.test(x)) ? v : undefined)
const COUNT = whole(10_000)
const SHARE = real(0, 1)
const SCORE = real(-100, 100)

const readTrace: Read = (v) => {
  if (!Array.isArray(v)) return undefined
  const steps = v.slice(0, 40).filter((s) => Array.isArray(s) && DAY_MS(s[0]) !== undefined && typeof s[1] === 'string').map((s) => [DAY_MS(s[0]), plain(s[1], 24)])
  return steps.length ? steps : undefined
}
const readValues: Read = (v) => (Array.isArray(v) && v.length > 0 && v.length <= 12 && v.every((x) => Number.isFinite(x)) ? v.map((x) => number(x, -1000, 1000)) : undefined)

const f = (name: string, column: string, type: string, read: Read, x: Pick<Field, 'must' | 'or'> = {}): Field => ({ name, column, type, read, ...x })
const must = { must: true } as const

const FIELDS: Field[] = [
  f('visit', 'visit', 'uuid', (v) => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : undefined), must),
  f('seq', 'seq', 'integer', (v) => (Number.isInteger(v) && (v as number) > 0 && (v as number) <= 2_000_000_000 ? v : undefined), must),
  f('edit', 'edit', 'integer', whole(1_000_000), { or: 0 }),
  f('epoch', 'epoch', 'integer', whole(1_000_000), { or: 0 }),
  f('at', 'at', 'timestamptz', (v) => v),
  f('about', 'about', 'text', matching(ID), must),
  f('q', 'q', 'text', matching(ID), must),
  f('kind', 'kind', 'text', matching(WORD), must),
  f('topic', 'topic', 'text', matching(WORD), { or: '' }),
  f('where', 'place', 'text', matching(WORD), { or: '' }),
  f('chars', 'chars', 'integer', whole(10_000), { or: 0 }),
  f('hard', 'hard', 'boolean', yes, { or: false }),
  f('taught', 'taught', 'boolean', yes, { or: false }),
  f('shown', 'shown_s', 'integer', whole(1_000_000_000)),
  f('card', 'card_rules', 'text[]', RULES),
  f('ok', 'ok', 'boolean', yes, must),
  f('given', 'given', 'text', text(300), { or: '' }),
  f('guessed', 'guessed', 'boolean', yes, { or: false }),
  f('ms', 'ms', 'integer', DAY_MS),
  f('first', 'first_ms', 'integer', DAY_MS),
  f('switches', 'switches', 'integer', COUNT),
  f('looks', 'looks', 'integer', COUNT),
  f('away', 'away_ms', 'integer', DAY_MS),
  f('idle', 'idle_ms', 'integer', DAY_MS),
  f('scrolls', 'scrolls', 'integer', COUNT),
  f('input', 'input', 'text', oneOf('touch', 'mouse', 'pen', 'key')),
  f('dwell', 'dwell_ms', 'integer', DAY_MS),
  f('replays', 'replays', 'integer', COUNT),
  f('handbook', 'handbook', 'integer', COUNT),
  f('screen', 'screen', 'text', oneOf('phone', 'tablet', 'desktop')),
  f('hour', 'hour', 'real', real(0, 24)),
  f('weekday', 'weekday', 'smallint', whole(6)),
  f('pos', 'pos', 'integer', whole(1_000_000), { or: 1 }),
  f('gap', 'gap_s', 'integer', whole(1_000_000_000)),
  f('p', 'p', 'real', SHARE),
  f('pMemory', 'p_memory', 'real', SHARE),
  f('pSkill', 'p_skill', 'real', SHARE),
  f('pRegression', 'p_regression', 'real', SHARE),
  f('pNetwork', 'p_network', 'real', SHARE),
  f('before', 'known_before', 'real', SHARE),
  f('known', 'known_given', 'real', SHARE),
  f('after', 'known_after', 'real', SHARE),
  f('pace', 'pace', 'real', SCORE),
  f('gain', 'gain', 'real', SCORE),
  f('move', 'move', 'text', matching(WORD)),
  f('trial', 'trial', 'boolean', yes),
  f('reward', 'reward', 'real', SCORE),
  f('values', 'move_values', 'real[]', readValues),
  f('trace', 'trace', 'jsonb', readTrace),
]
const KEY = ['visit', 'seq']

/** A cleaned answer, by column name. */
export type Row = Record<string, unknown> & { visit: string; seq: number }

export const cleanSignal = (raw: unknown, now = Date.now()): Row | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const sent = raw as Record<string, unknown>
  const row: Record<string, unknown> = {}
  for (const { name, column, read, must, or } of FIELDS) {
    const v = (Object.hasOwn(sent, name) ? read(sent[name]) : undefined) ?? or
    if (v !== undefined) row[column] = v
    else if (must) return null
  }
  const at = sensibleTime(sent.at, now)
  row.at = at
  /* The models need these two. Our own pages always send them. */
  row.hour ??= new Date(at).getUTCHours()
  row.weekday ??= new Date(at).getUTCDay()
  return row as Row
}

/** Cleans a batch. When it holds the same answer twice, the latest version counts. */
export const cleanSignals = (raw: unknown, max: number): Row[] => {
  const rows = new Map<string, Row>()
  for (const x of Array.isArray(raw) ? raw.slice(0, max) : []) { const r = cleanSignal(x), k = r && `${r.visit} ${r.seq}`; if (r && k && !((rows.get(k)?.edit as number) > (r.edit as number))) rows.set(k, r) }
  return [...rows.values()]
}

/** The highest answer number known from each visit. */
export const cleanSeen = (raw: unknown): Record<string, number> => {
  const out: Record<string, number> = {}
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw).slice(0, 5000)) if (UUID.test(k) && Number.isInteger(v) && v >= 0 && v <= 2_000_000_000) out[k.toLowerCase()] = v
  }
  return out
}

/* ---------- SQL, built from the list above ---------- */

export const COLUMNS = FIELDS.map((x) => x.column)
/**
 * $1 is the user, $2 the rows as JSON, $3 the last erase that their browser knew of, $4 the daily cap. When there was a newer erase or the cap is reached, nothing is saved.
 * The lock makes an erase that starts right now wait, so it takes these rows with it. An older version of a row that arrives late changes nothing.
 */
export const SAVE_SIGNALS = `insert into answer_signals (user_id, ${COLUMNS.join(', ')})
  select $1, ${COLUMNS.map((c) => `s.${c}`).join(', ')} from jsonb_to_recordset($2::jsonb) as s(${FIELDS.map((x) => `${x.column} ${x.type}`).join(', ')})
  where exists (select 1 from learner_models m where m.user_id = $1 and m.since is not distinct from $3::timestamptz for share)
    and (select count(*) from answer_signals where user_id = $1 and received_at > now() - interval '1 day') < $4
  on conflict (user_id, visit, seq) do update set ${COLUMNS.filter((c) => !KEY.includes(c)).map((c) => `${c} = excluded.${c}`).join(', ')}
  where excluded.edit >= answer_signals.edit`

/** A table row in the form the browser uses, without the fields that are empty. */
export const toSignal = (row: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(FIELDS.flatMap(({ name, column }) => {
    const v = row[column]
    return v === null || v === undefined ? [] : [[name, column === 'at' ? new Date(v as string).toISOString() : v]]
  }))

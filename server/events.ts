/** What the log accepts. Anything else is dropped, so the log can only hold what is described here. */
type Kind = 'string' | 'number' | 'boolean'

export const EVENT_FIELDS: Record<string, Record<string, Kind>> = {
  screen: { name: 'string' },
  day_started: { day: 'number', kind: 'string' },
  day_finished: { day: 'number', kind: 'string', right: 'number', total: 'number' },
  exam_started: {},
  exam_finished: { right: 'number', total: 'number' },
  card_read: { rule: 'string', day: 'number' },
  /* `signal` means that the same answer is also a row in `answer_signals`. */
  answer: { q: 'string', rule: 'string', ok: 'boolean', given: 'string', where: 'string', ms: 'number', signal: 'boolean' },
  coaching_started: { count: 'number' },
  coaching_finished: { fixed: 'number', total: 'number' },
  coaching_skipped: {},
  drill_started: { name: 'string', count: 'number' },
  drill_finished: { name: 'string', right: 'number', total: 'number' },
  drive_started: {},
  drive_finished: { right: 'number', total: 'number' },
  signals_on: {},
  signals_off: {},
  rest_stop: { done: 'number', left: 'number' },
  left_early: { where: 'string' },
  replayed: { rule: 'string' },
  handbook_opened: { page: 'number', see: 'string' },
  number_card: { card: 'string' },
  rule_opened: { rule: 'string' },
  setting_changed: { name: 'string', value: 'string' },
  destination_saved: {},
  reminder_saved: { time: 'string' },
  mistakes_copied: { count: 'number' },
  progress_reset: {},
  progress_loaded: {},
}

export interface CleanEvent { id: string; at: string; type: string; data: Record<string, string | number | boolean> }

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Text the database can always store: cut to length, without zero bytes or half of an emoji. */
export const plain = (v: string, max: number): string =>
  v.slice(0, max).replace(/\u0000|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')

/** A device clock can be wrong. Keeps times that make sense and uses ours otherwise. */
export const sensibleTime = (v: unknown, now = Date.now()): string => {
  const sent = typeof v === 'string' ? Date.parse(v) : NaN
  return new Date(Number.isFinite(sent) && sent <= now + 5 * 60_000 && sent > now - 90 * 86_400_000 ? sent : now).toISOString()
}

export const cleanEvent = (raw: unknown, now = Date.now()): CleanEvent | null => {
  const e = raw as { id?: unknown; at?: unknown; type?: unknown; data?: unknown } | null
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !UUID.test(e.id) || typeof e.type !== 'string') return null
  const fields = Object.hasOwn(EVENT_FIELDS, e.type) ? EVENT_FIELDS[e.type] : undefined
  if (!fields) return null
  const data: CleanEvent['data'] = {}
  const given = (e.data && typeof e.data === 'object' ? e.data : {}) as Record<string, unknown>
  for (const [k, kind] of Object.entries(fields)) {
    const v = Object.hasOwn(given, k) ? given[k] : undefined
    if (typeof v !== kind) continue
    if (typeof v === 'string') data[k] = plain(v, 300)
    else if (typeof v === 'number') { if (Number.isFinite(v)) data[k] = Math.round(Math.max(-1e9, Math.min(1e9, v))) }
    else data[k] = v as boolean
  }
  return { id: e.id, at: sensibleTime(e.at, now), type: e.type, data }
}

/** What the log accepts. Anything else is dropped, so the log can only hold what is described here. */
type Kind = 'string' | 'number' | 'boolean'

export const EVENT_FIELDS: Record<string, Record<string, Kind>> = {
  screen: { name: 'string' },
  day_started: { day: 'number', kind: 'string' },
  day_finished: { day: 'number', kind: 'string', right: 'number', total: 'number' },
  exam_started: {},
  exam_finished: { right: 'number', total: 'number' },
  card_read: { rule: 'string', day: 'number' },
  answer: { q: 'string', rule: 'string', ok: 'boolean', given: 'string', where: 'string', ms: 'number' },
  coaching_started: { count: 'number' },
  coaching_finished: { fixed: 'number', total: 'number' },
  coaching_skipped: {},
  rest_stop: { done: 'number', left: 'number' },
  left_early: { where: 'string' },
  replayed: { rule: 'string' },
  handbook_opened: { page: 'number' },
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const cleanEvent = (raw: unknown, now = Date.now()): CleanEvent | null => {
  const e = raw as { id?: unknown; at?: unknown; type?: unknown; data?: unknown } | null
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !UUID.test(e.id) || typeof e.type !== 'string') return null
  const fields = Object.hasOwn(EVENT_FIELDS, e.type) ? EVENT_FIELDS[e.type] : undefined
  if (!fields) return null
  const sent = typeof e.at === 'string' ? Date.parse(e.at) : NaN
  /* A device clock can be wrong. Keep times that make sense and use ours otherwise. */
  const at = Number.isFinite(sent) && sent <= now + 5 * 60_000 && sent > now - 90 * 86_400_000 ? sent : now
  const data: CleanEvent['data'] = {}
  const given = (e.data && typeof e.data === 'object' ? e.data : {}) as Record<string, unknown>
  for (const [k, kind] of Object.entries(fields)) {
    const v = Object.hasOwn(given, k) ? given[k] : undefined
    if (typeof v !== kind) continue
    if (typeof v === 'string') data[k] = v.replace(/\u0000/g, '').slice(0, 300)
    else if (typeof v === 'number') { if (Number.isFinite(v)) data[k] = Math.round(Math.max(-1e9, Math.min(1e9, v))) }
    else data[k] = v as boolean
  }
  return { id: e.id, at: new Date(at).toISOString(), type: e.type, data }
}

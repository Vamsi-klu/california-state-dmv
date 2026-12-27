import { BLOCK, keepBest } from './engine'
import type { ConceptState, State, StopId } from './engine'

/** Combines progress from two devices so that neither one's work is lost. Settings come from `mine`, except the pause on measuring: there the latest choice counts everywhere. */
export const mergeStates = (mine: State, theirs: State): State => {
  /* "Start over" beats anything saved before it. */
  const a = mine.epoch ?? 0
  const b = theirs.epoch ?? 0
  const { signals, signalsAt } = (theirs.signalsAt ?? '') > (mine.signalsAt ?? '') ? theirs : mine
  if (a !== b) { const newer = a > b ? mine : theirs; return newer.signalsAt === signalsAt ? newer : { ...newer, signals, signalsAt } }

  const concepts: Record<string, ConceptState> = { ...theirs.concepts }
  for (const [id, c] of Object.entries(mine.concepts)) {
    const o = theirs.concepts[id]
    concepts[id] = !o ? c : { ...(o.seen > c.seen ? o : c), studied: c.studied || o.studied, tested: c.tested || o.tested }
  }
  const asked = { ...theirs.asked }
  for (const [id, n] of Object.entries(mine.asked)) asked[id] = Math.max(n, asked[id] ?? 0)

  /* A study day can open again for new rules. The result that covers more of them counts. */
  const days = { ...theirs.days, ...mine.days }
  for (const [day, r] of Object.entries(theirs.days)) if (r.total > days[Number(day) as StopId]!.total) days[Number(day) as StopId] = r
  const key = (e: State['exams'][number]) => `${e.on}|${e.right}|${e.total}`
  const exams = [...mine.exams]
  const left = mine.exams.map(key)
  for (const e of theirs.exams) { const i = left.indexOf(key(e)); if (i >= 0) left.splice(i, 1); else exams.push(e) }
  exams.sort((x, y) => x.on.localeCompare(y.on))

  /* Practice by topic: the device that asked about a fact more often knows it best. */
  const bank = { ...theirs.bank }
  for (const [id, m] of Object.entries(mine.bank ?? {})) { const o = bank[id]; if (!o || m.n > o.n || (m.n === o.n && m.on >= o.on)) bank[id] = m }
  const runs = { ...theirs.runs }
  for (const [n, r] of Object.entries(mine.runs ?? {})) runs[n] = !runs[n] || r.on >= runs[n].on ? keepBest(r, runs[n]) : keepBest(runs[n], r)
  /* The drill started last stays open, as far as it got anywhere. One that was finished or dropped on either device stays closed. */
  const drillDone = [mine.drillDone, theirs.drillDone].sort().filter((x) => x !== undefined).at(-1)
  const drill = [mine.drill, theirs.drill].filter((d) => d !== undefined).filter((d) => !drillDone || (d.at ?? '') > drillDone).sort((x, y) => (y.at ?? '').localeCompare(x.at ?? '') || y.marks.length - x.marks.length)[0]

  /* How much was done in it. A card of the revision day has four rules. */
  const size = (s?: State['session']) => (s ? Object.keys(s.answers).length + (s.learned ?? 0) * (s.kind === 'review' ? BLOCK : 1) : -1)
  /* When the other device finished that day in the meantime, a session is over. Its own result from before, for a day that got new rules, does not end it. */
  const ended = (s: State) => !!s.session?.day && days[s.session.day]?.total !== s.days[s.session.day]?.total
  const open = [mine, theirs].filter((s) => s.session && (s === mine || s.session.day) && !ended(s)).map((s) => s.session)
  const session = open.sort((x, y) => size(y) - size(x))[0]

  return {
    ...mine, concepts, asked, days, exams, session, drill, drillDone, signals, signalsAt,
    ...(mine.bank || theirs.bank ? { bank } : {}), ...(mine.runs || theirs.runs ? { runs } : {}), ...(mine.met || theirs.met ? { met: true } : {}),
    testDate: mine.testDate ?? theirs.testDate, reason: mine.reason ?? theirs.reason,
    activeDates: [...new Set([...mine.activeDates, ...theirs.activeDates])].sort(),
  }
}

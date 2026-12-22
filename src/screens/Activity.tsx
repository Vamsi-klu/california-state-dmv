import { useEffect, useState } from 'react'
import { CONCEPT, QUESTION } from '../data'
import { ApiError, api } from '../lib/account'
import type { Loaded } from '../lib/bank'
import { planFor } from '../lib/engine'
import type { DayNo } from '../lib/engine'
import { Back } from '../ui/bits'

interface Entry { id: string; at: string; type: string; data: Record<string, string | number | boolean> }
interface Page { events: Entry[]; next: string | null; summary?: { events: number; answers: number; right: number; ms: number; logins: number } }
type Show = 'all' | 'practice' | 'account'

const SCREENS: Record<string, string> = { home: 'home', quiz: 'the quiz', lesson: 'coaching', fix: 'coaching', result: 'results', notebook: 'the mistakes notebook', rules: 'the rule book', numbers: 'number cards', exam: 'the practice exam', activity: 'your activity', topics: 'the topics', drill: 'topic practice', drive: 'a drive with your instructor', dashboard: 'your progress' }
const WHERE: Record<string, string> = { study: 'study check', test: 'test', exam: 'practice exam', coaching: 'coaching', topics: 'topic practice', 'site-test': 'practice test', drive: 'drive with your instructor' }
const ruleName = (v: unknown) => CONCEPT.get(String(v))?.title ?? 'a rule'
const dayName = (v: unknown) => { const n = Number(v); return n >= 1 && n <= 7 ? `day ${n}, ${planFor(n as DayNo).title}` : 'a day' }

export const describe = ({ type, data: d }: Entry, bank?: Loaded): { title: string; detail?: string; mood?: 'ok' | 'miss' } => {
  switch (type) {
    case 'answer': return {
      title: `${d.ok ? 'Right' : 'Wrong'}: ${QUESTION.get(String(d.q))?.q ?? bank?.question.get(String(d.q))?.q.q ?? ruleName(d.rule)}`, mood: d.ok ? 'ok' : 'miss',
      detail: [d.given && `You picked "${d.given}"`, typeof d.ms === 'number' && `${(d.ms / 1000).toFixed(1)} seconds`, WHERE[String(d.where)]].filter(Boolean).join(', '),
    }
    case 'card_read': return { title: `Read the rule "${ruleName(d.rule)}"` }
    case 'day_started': return { title: `Started ${dayName(d.day)}` }
    case 'day_finished': return { title: `Finished ${dayName(d.day)}`, detail: `${d.right} of ${d.total} right` }
    case 'exam_started': return { title: 'Started a practice exam' }
    case 'exam_finished': return { title: 'Finished a practice exam', detail: `${d.right} of ${d.total} right` }
    case 'coaching_started': return { title: 'Started coaching', detail: `${d.count} to go over` }
    case 'coaching_finished': return { title: 'Finished coaching', detail: `${d.fixed} of ${d.total} fixed` }
    case 'coaching_skipped': return { title: 'Skipped coaching' }
    case 'drill_started': return { title: `Started practice: ${d.name}`, detail: `${d.count} questions` }
    case 'drill_finished': return { title: `Finished practice: ${d.name}`, detail: `${d.right} of ${d.total} right the first time` }
    case 'drive_started': return { title: 'Started a drive with your instructor' }
    case 'drive_finished': return { title: 'Ended a drive with your instructor', detail: `${d.right} of ${d.total} right` }
    case 'signals_off': return { title: 'Paused what your instructor measures' }
    case 'signals_on': return { title: 'Turned on what your instructor measures' }
    case 'signals_erased': return { title: 'Erased what your instructor learned' }
    case 'rest_stop': return { title: 'Reached a rest stop', detail: `${d.done} done, ${d.left} to go` }
    case 'left_early': return { title: `Stopped in the middle of ${WHERE[String(d.where)] ?? 'a session'}`, detail: 'Place saved' }
    case 'screen': return { title: `Opened ${SCREENS[String(d.name)] ?? 'a page'}` }
    case 'replayed': return { title: `Replayed the animation for "${ruleName(d.rule)}"` }
    case 'handbook_opened': return { title: d.see ? `Opened the handbook at "${d.see}"` : `Opened handbook page ${d.page}` }
    case 'number_card': return { title: `Checked a number card: ${d.card}` }
    case 'rule_opened': return { title: `Looked up "${ruleName(d.rule)}"` }
    case 'setting_changed': return { title: `Changed ${d.name}`, detail: String(d.value) }
    case 'destination_saved': return { title: 'Changed your first drive' }
    case 'reminder_saved': return { title: 'Saved a reminder', detail: String(d.time) }
    case 'mistakes_copied': return { title: 'Copied your mistakes' }
    case 'progress_reset': return { title: 'Started over' }
    case 'signed_up': return { title: 'Created your account' }
    case 'logged_in': return { title: 'Logged in' }
    case 'login_failed': return { title: 'Someone tried to log in with a wrong password', mood: 'miss' }
    case 'logged_out': return { title: 'Logged out' }
    case 'logged_out_everywhere': return { title: 'Logged out on all devices' }
    case 'password_changed': return { title: 'Changed your password' }
    case 'recovery_code_made': return { title: 'Made a new recovery code' }
    case 'password_reset': return { title: 'Reset your password with the recovery code' }
    default: return { title: type.replace(/_/g, ' ') }
  }
}

const dateLine = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
const timeLine = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

export const Activity = ({ before, bank, onHome }: { /** Sends anything still waiting, so the list is complete. */ before: () => Promise<unknown>; /** For the words of questions from the 20 tests. */ bank?: Loaded; onHome: () => void }) => {
  const [show, setShow] = useState<Show>('all')
  const [page, setPage] = useState<Page>()
  const [summary, setSummary] = useState<Page['summary']>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    setPage(undefined); setError('')
    before().then(() => api<Page>(`activity?show=${show}`)).then((p) => { if (live) { setPage(p); setSummary(p.summary) } }).catch((e: ApiError) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [show]) // eslint-disable-line

  const more = async () => {
    if (!page?.next) return
    setBusy(true)
    try { const p = await api<Page>(`activity?show=${show}&before=${encodeURIComponent(page.next)}`); setPage({ events: [...page.events, ...p.events], next: p.next }) } catch (e) { setError((e as ApiError).message) } finally { setBusy(false) }
  }
  const days: { day: string; items: Entry[] }[] = []
  for (const e of page?.events ?? []) { const day = dateLine(e.at); const last = days[days.length - 1]; if (last?.day === day) last.items.push(e); else days.push({ day, items: [e] }) }

  return (
    <main className="page activity">
      <Back onClick={onHome} />
      <h1>Your activity</h1>
      {summary && <p>{summary.answers ? `${summary.answers.toLocaleString('en-US')} questions answered, ${Math.round((summary.right / summary.answers) * 100)}% right${summary.ms >= 1000 ? `, about ${Math.round(summary.ms / 1000)} seconds each` : ''}.` : 'Every answer, page and login will show up here.'}</p>}
      <div className="legs light" role="radiogroup" aria-label="What to show">
        {([['all', 'Everything'], ['practice', 'Practice'], ['account', 'Account']] as const).map(([v, label]) => <label key={v}><input type="radio" name="show" checked={show === v} onChange={() => setShow(v)} /><span><b>{label}</b></span></label>)}
      </div>
      {error && <p className="alert" role="alert">{error}</p>}
      {!page && !error && <p role="status">Loading</p>}
      {page && !page.events.length && <p>Nothing here yet.</p>}
      {days.map((d) => (
        <section key={d.day}>
          <h2>{d.day}</h2>
          <ul className="log">{d.items.map((e) => { const x = describe(e, bank); return <li key={e.id} className={x.mood}><time dateTime={e.at}>{timeLine(e.at)}</time><div><p>{x.title}</p>{x.detail && <p className="small">{x.detail}</p>}</div></li> })}</ul>
        </section>
      ))}
      <div className="actions">
        {page?.next && <button type="button" className="go" disabled={busy} onClick={more}>Show older</button>}
        {!!page?.events.length && <a className="quiet" href="/api/download" download>Download everything</a>}
      </div>
    </main>
  )
}

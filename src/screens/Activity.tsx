import { useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import { CONCEPT } from '../data'
import { ApiError, api, currentSpeaker } from '../lib/account'
import type { Loaded } from '../lib/bank'
import { askedThen, dayNumber, planFor } from '../lib/engine'
import type { StopId } from '../lib/engine'
import { Back } from '../ui/bits'

interface Entry { id: string; at: string; type: string; data: Record<string, string | number | boolean> }
interface Page { events: Entry[]; next: string | null; summary?: { events: number; answers: number; right: number; ms: number; logins: number } }
type Show = 'all' | 'practice' | 'account'

const SCREENS: Record<string, string> = { home: 'home', quiz: 'the quiz', lesson: 'coaching', fix: 'coaching', result: 'results', notebook: 'the mistakes notebook', rules: 'the rule book', numbers: 'number cards', exam: 'the practice exam', activity: 'your activity', topics: 'the topics', drill: 'topic practice', drive: 'a drive with your instructor', dashboard: 'your progress' }
const WHERE: Record<string, string> = { study: 'study check', review: 'revision', test: 'test', exam: 'practice exam', coaching: 'coaching', topics: 'topic practice', 'site-test': 'practice test', drive: 'drive with your instructor' }
const ruleName = (v: unknown) => CONCEPT.get(String(v))?.title ?? 'a rule'
const dayName = (v: unknown) => { const day = Number(v) as StopId, n = dayNumber(day); return n ? `day ${n}, ${planFor(day).title}` : 'a day' }

export const describe = ({ type, data: d }: Entry, bank?: Loaded): { title: string; detail?: string; mood?: 'ok' | 'miss' } => {
  switch (type) {
    case 'answer': return {
      title: `${d.ok ? 'Right' : 'Wrong'}: ${askedThen(String(d.q), d.given)?.q ?? bank?.question.get(String(d.q))?.q.q ?? ruleName(d.rule)}`, mood: d.ok ? 'ok' : 'miss',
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

const DATE_FMT = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
const TIME_FMT = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
const dateLine = (iso: string) => DATE_FMT.format(new Date(iso))
const timeLine = (iso: string) => TIME_FMT.format(new Date(iso))

export const ClearLog = ({ step, error, onConfirm, onCancel }: { step: 'ask' | 'busy'; error: string; onConfirm: () => void; onCancel: () => void }) => (
  <div className="sure" role="group" aria-label="Delete your activity log">
    <p>This deletes your activity log for good. Your scores, topics and account stay. You cannot undo it.</p>
    <div className="actions">
      <button type="button" className="danger" disabled={step === 'busy'} onClick={onConfirm}>{step === 'busy' ? 'Deleting' : 'Yes, delete log'}</button>
      <button type="button" className="quiet" disabled={step === 'busy'} autoFocus onClick={onCancel}>Keep it</button>
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
  </div>
)

export interface ActivityProps {
  /** Sends anything still waiting, so the list is complete. */
  before: () => Promise<unknown>
  /** For the words of questions from the 20 tests. */
  bank?: Loaded
  /** Deletes the user's activity log on the server and clears local queued events. */
  onClearLog?: () => Promise<void>
  onHome: () => void
}

export const Activity = ({ before, bank, onClearLog, onHome }: ActivityProps) => {
  const [show, setShow] = useState<Show>('all')
  const [page, setPage] = useState<Page>()
  const [summary, setSummary] = useState<Page['summary']>()
  const [error, setError] = useState('')
  const [moreError, setMoreError] = useState('')
  const [dlError, setDlError] = useState('')
  const [dlBusy, setDlBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [clearStep, setClearStep] = useState<'' | 'ask' | 'busy' | 'done'>('')
  const [clearError, setClearError] = useState('')

  useEffect(() => {
    let live = true
    setPage(undefined); setError(''); setMoreError(''); setDlError(''); setClearStep(''); setClearError('')
    before().then(() => api<Page>(`activity?show=${show}`)).then((p) => { if (live) { setPage(p); setSummary(p.summary) } }).catch((e: ApiError) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [show, attempt]) // eslint-disable-line

  const more = async () => {
    if (!page?.next) return
    setBusy(true); setMoreError('')
    try { const p = await api<Page>(`activity?show=${show}&before=${encodeURIComponent(page.next)}`); setPage({ events: [...page.events, ...p.events], next: p.next }) } catch (e) { setMoreError((e as ApiError).message) } finally { setBusy(false) }
  }
  const download = async (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    if (dlBusy) return
    setDlBusy(true); setDlError('')
    try {
      await before()
      const who = currentSpeaker()
      const res = await fetch('/api/download', { cache: 'no-store', headers: who ? { 'x-user': who } : {} })
      if (!res.ok || !res.headers.get('content-type')?.includes('text/csv')) {
        const j = await res.json().catch(() => null) as { error?: string } | null
        throw new Error(j?.error ?? (res.status === 401 ? 'Your login has ended. Log in again to download.' : 'Could not download right now. Try again in a minute.'))
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement('a'), { href: url, download: 'permit-activity.csv' })
      document.body.append(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch (err) {
      setDlError(err instanceof TypeError ? 'You seem to be offline. Reconnect and try again.' : (err as Error).message)
    } finally { setDlBusy(false) }
  }
  const clearLog = async () => {
    if (!onClearLog) return
    setClearStep('busy'); setClearError('')
    try {
      await onClearLog()
      setPage({ events: [], next: null })
      setSummary({ events: 0, answers: 0, right: 0, ms: 0, logins: 0 })
      setClearStep('done')
    } catch (e) { setClearError((e as Error).message); setClearStep('ask') }
  }
  const hasEvents = !!page && (page.events.length > 0 || (summary?.events ?? 0) > 0)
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
      {error && (
        <>
          <p className="alert" role="alert">{error}</p>
          <div className="actions"><button type="button" className="go" onClick={() => setAttempt((n) => n + 1)}>Try again</button></div>
        </>
      )}
      {!page && !error && <p role="status">Loading</p>}
      {page && !page.events.length && clearStep !== 'done' && <p>Nothing here yet.</p>}
      {clearStep === 'done' && <p role="status">Your activity log is deleted.</p>}
      {days.map((d) => (
        <section key={d.day}>
          <h2>{d.day}</h2>
          <ul className="log">{d.items.map((e) => { const x = describe(e, bank); return <li key={e.id} className={x.mood}><time dateTime={e.at}>{timeLine(e.at)}</time><div><p>{x.title}</p>{x.detail && <p className="small">{x.detail}</p>}</div></li> })}</ul>
        </section>
      ))}
      {(page?.next || hasEvents) && (
        <div className="actions">
          {page?.next && <button type="button" className="go" disabled={busy} onClick={more}>{busy ? 'Loading' : 'Show older'}</button>}
          {!!page?.events.length && <a className="quiet" href="/api/download" download="permit-activity.csv" aria-disabled={dlBusy || undefined} onClick={download}>{dlBusy ? 'Downloading' : 'Download everything'}</a>}
          {onClearLog && hasEvents && clearStep !== 'ask' && clearStep !== 'busy' && <button type="button" className="quiet" onClick={() => { setClearStep('ask'); setClearError('') }}>Delete log</button>}
        </div>
      )}
      {moreError && <p className="alert" role="alert">{moreError}</p>}
      {dlError && <p className="alert" role="alert">{dlError}</p>}
      {(clearStep === 'ask' || clearStep === 'busy') && <ClearLog step={clearStep} error={clearError} onConfirm={clearLog} onCancel={() => { setClearStep(''); setClearError('') }} />}
    </main>
  )
}

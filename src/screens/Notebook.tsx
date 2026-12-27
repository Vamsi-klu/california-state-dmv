import { useState } from 'react'
import { CONCEPT, RULES } from '../data'
import type { Rule } from '../data'
import { useTrack } from '../lib/account'
import { missedFacts } from '../lib/bank'
import type { Loaded } from '../lib/bank'
import { lessonQueue } from '../lib/engine'
import type { State } from '../lib/engine'
import { mistakesText } from '../lib/share'
import { Back, HandbookLink } from '../ui/bits'
import { FactRow } from '../ui/FactRow'
import { Points } from '../ui/Points'

const Row = ({ r, extra }: { r: Rule; extra?: string }) => {
  const track = useTrack()
  return <details onToggle={(e) => { if (e.currentTarget.open) track('rule_opened', { rule: r.id }) }}><summary>{r.title}{extra && <span>{extra}</span>}</summary><Points of={r.points} /><p><strong>Remember:</strong> {r.hook}</p><HandbookLink page={r.page} /></details>
}

export interface NotebookProps {
  state: State; today: string; onFix: () => void; onHome: () => void
  /** The 20 tests, once they are loaded. */
  bank?: Loaded
  bankError?: string | null
  onRetry?: () => void
  onPractice: () => void
}
export const Notebook = ({ state, today, bank, bankError, onRetry, onFix, onPractice, onHome }: NotebookProps) => {
  const [copyState, setCopyState] = useState<'' | 'ok' | 'fail'>('')
  const track = useTrack()
  const broken = lessonQueue(state, today, true).map((id) => CONCEPT.get(id)!)
  const missed = bank ? missedFacts(bank, state) : []
  const localMissed = !bank ? Object.values(state.bank ?? {}).filter((m) => !m.ok).length : 0
  const bankPending = !bank && (!!bankError || localMissed > 0)
  const back = RULES.filter((r) => state.concepts[r.id]?.dueOn && !state.concepts[r.id].needsLesson)
  const solid = RULES.filter((r) => { const c = state.concepts[r.id]; return c?.lastRight && !c.dueOn })
  const fresh = RULES.filter((r) => !state.concepts[r.id]?.seen)
  const copy = async () => { try { await navigator.clipboard.writeText(mistakesText(broken.map((r) => r.id), missed)); setCopyState('ok'); track('mistakes_copied', { count: broken.length + missed.length }) } catch { setCopyState('fail') } }
  return (
    <main className="page">
      <Back onClick={onHome} />
      <h1>Mistakes notebook</h1>
      {broken.length + missed.length > 0 && (
        <div className="actions">
          <button type="button" className="quiet" onClick={copy}>{copyState === 'ok' ? 'Copied' : 'Copy the list'}</button>
          <span className="sr-only" role="status">{copyState === 'ok' ? 'Mistakes copied to clipboard.' : ''}</span>
        </div>
      )}
      {copyState === 'fail' && <p className="alert" role="alert">Could not copy automatically. Your browser blocked clipboard access.</p>}
      {(broken.length > 0 || (!missed.length && !bankPending)) && <section>
        <h2>To fix</h2>
        {broken.length ? <>
          <p>You missed these. Each one gets a short coaching card and a new question.</p>
          {broken.map((r) => <Row key={r.id} r={r} extra={state.concepts[r.id].wrong > 1 ? `missed ${state.concepts[r.id].wrong} times` : undefined} />)}
          <div className="actions"><button type="button" className="go" onClick={onFix}>Coach me on these</button></div>
        </> : <p>Nothing waiting. Missed rules show up here.</p>}
      </section>}
      {!bank && bankError && <section>
        <h2>To fix from the 20 tests</h2>
        <p className="alert" role="alert">{bankError}</p>
        {onRetry && <div className="actions"><button type="button" className="go" onClick={onRetry}>Try again</button></div>}
      </section>}
      {!bank && !bankError && localMissed > 0 && <section>
        <h2>To fix from the 20 tests</h2>
        <p className="loading" role="status">Loading your missed questions</p>
      </section>}
      {missed.length > 0 && <section>
        <h2>To fix from the 20 tests</h2>
        <p>You missed these in topic practice or on a drive with your instructor.</p>
        <div className="actions"><button type="button" className="go" onClick={onPractice}>{missed.length > 20 ? 'Practice 20 of these' : 'Practice these'}</button></div>
        <ul className="fact-rows">{missed.map((f) => <FactRow key={f.id} f={f} />)}</ul>
      </section>}
      {back.length > 0 && <section><h2>One check left</h2><p>Mistakes you fixed, and rules you were not sure of on the revision day. They come back in the next tests.</p>{back.map((r) => <Row key={r.id} r={r} />)}</section>}
      {solid.length > 0 && <section><h2>You know these ({solid.length})</h2>{solid.map((r) => <Row key={r.id} r={r} />)}</section>}
      {fresh.length > 0 && <section><h2>Not seen yet ({fresh.length})</h2>{fresh.map((r) => <Row key={r.id} r={r} />)}</section>}
    </main>
  )
}

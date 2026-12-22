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

interface Props {
  state: State; today: string; onFix: () => void; onHome: () => void
  /** The 20 tests, once they are loaded. */
  bank?: Loaded
  onPractice: () => void
}
export const Notebook = ({ state, today, bank, onFix, onPractice, onHome }: Props) => {
  const [copied, setCopied] = useState(false)
  const track = useTrack()
  const broken = lessonQueue(state, today, true).map((id) => CONCEPT.get(id)!)
  const missed = bank ? missedFacts(bank, state) : []
  const back = RULES.filter((r) => state.concepts[r.id]?.dueOn && !state.concepts[r.id].needsLesson)
  const solid = RULES.filter((r) => { const c = state.concepts[r.id]; return c?.lastRight && !c.dueOn })
  const fresh = RULES.filter((r) => !state.concepts[r.id]?.seen)
  const copy = async () => { try { await navigator.clipboard.writeText(mistakesText(broken.map((r) => r.id), missed)); setCopied(true); track('mistakes_copied', { count: broken.length + missed.length }) } catch { setCopied(false) } }
  return (
    <main className="page">
      <Back onClick={onHome} />
      <h1>Mistakes notebook</h1>
      {broken.length + missed.length > 0 && <div className="actions"><button type="button" className="quiet" onClick={copy}>{copied ? 'Copied' : 'Copy the list'}</button></div>}
      {(broken.length > 0 || !missed.length) && <section>
        <h2>To fix</h2>
        {broken.length ? <>
          <p>You missed these. Each one gets a short coaching card and a new question.</p>
          {broken.map((r) => <Row key={r.id} r={r} extra={state.concepts[r.id].wrong > 1 ? `missed ${state.concepts[r.id].wrong} times` : undefined} />)}
          <div className="actions"><button type="button" className="go" onClick={onFix}>Coach me on these</button></div>
        </> : <p>Nothing waiting. Missed rules show up here.</p>}
      </section>}
      {missed.length > 0 && <section>
        <h2>To fix from the 20 tests</h2>
        <p>You missed these in topic practice or on a drive with your instructor.</p>
        <div className="actions"><button type="button" className="go" onClick={onPractice}>{missed.length > 20 ? 'Practice 20 of these' : 'Practice these'}</button></div>
        <ul className="fact-rows">{missed.map((f) => <FactRow key={f.id} f={f} />)}</ul>
      </section>}
      {back.length > 0 && <section><h2>Fixed, one check left</h2><p>These come back once in a later test.</p>{back.map((r) => <Row key={r.id} r={r} />)}</section>}
      {solid.length > 0 && <section><h2>You know these ({solid.length})</h2>{solid.map((r) => <Row key={r.id} r={r} />)}</section>}
      {fresh.length > 0 && <section><h2>Not seen yet ({fresh.length})</h2>{fresh.map((r) => <Row key={r.id} r={r} />)}</section>}
    </main>
  )
}

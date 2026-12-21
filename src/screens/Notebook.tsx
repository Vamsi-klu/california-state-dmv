import { useState } from 'react'
import { CONCEPT, RULES } from '../data'
import type { Rule } from '../data'
import { useTrack } from '../lib/account'
import { lessonQueue } from '../lib/engine'
import type { State } from '../lib/engine'
import { mistakesText } from '../lib/share'
import { Back, HandbookLink } from '../ui/bits'

const Row = ({ r, extra }: { r: Rule; extra?: string }) => {
  const track = useTrack()
  return <details onToggle={(e) => { if (e.currentTarget.open) track('rule_opened', { rule: r.id }) }}><summary>{r.title}{extra && <span>{extra}</span>}</summary><p>{r.rule}</p><p><strong>Remember:</strong> {r.hook}</p><HandbookLink page={r.page} /></details>
}

export const Notebook = ({ state, today, onFix, onHome }: { state: State; today: string; onFix: () => void; onHome: () => void }) => {
  const [copied, setCopied] = useState(false)
  const track = useTrack()
  const broken = lessonQueue(state, today, true).map((id) => CONCEPT.get(id)!)
  const back = RULES.filter((r) => state.concepts[r.id]?.dueOn && !state.concepts[r.id].needsLesson)
  const solid = RULES.filter((r) => { const c = state.concepts[r.id]; return c?.lastRight && !c.dueOn })
  const fresh = RULES.filter((r) => !state.concepts[r.id]?.seen)
  const copy = async () => { try { await navigator.clipboard.writeText(mistakesText(broken.map((r) => r.id))); setCopied(true); track('mistakes_copied', { count: broken.length }) } catch { setCopied(false) } }
  return (
    <main className="page">
      <Back onClick={onHome} />
      <h1>Mistakes notebook</h1>
      <section>
        <h2>To fix</h2>
        {broken.length ? <>
          <p>You missed these. Each one gets a short coaching card and a new question.</p>
          {broken.map((r) => <Row key={r.id} r={r} extra={state.concepts[r.id].wrong > 1 ? `missed ${state.concepts[r.id].wrong} times` : undefined} />)}
          <div className="actions"><button type="button" className="go" onClick={onFix}>Coach me on these</button><button type="button" className="quiet" onClick={copy}>{copied ? 'Copied' : 'Copy the list'}</button></div>
        </> : <p>Nothing waiting. Missed rules show up here.</p>}
      </section>
      {back.length > 0 && <section><h2>Fixed, one check left</h2><p>These come back once in a later test.</p>{back.map((r) => <Row key={r.id} r={r} />)}</section>}
      {solid.length > 0 && <section><h2>You know these ({solid.length})</h2>{solid.map((r) => <Row key={r.id} r={r} />)}</section>}
      {fresh.length > 0 && <section><h2>Not seen yet ({fresh.length})</h2>{fresh.map((r) => <Row key={r.id} r={r} />)}</section>}
    </main>
  )
}

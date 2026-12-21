import { useEffect, useRef } from 'react'
import { CONCEPT } from '../data'
import type { Question } from '../data'
import { answerText } from '../lib/engine'
import { HandbookLink, VisualView } from './bits'
import { showsAnswer } from './QuestionCard'

const RIGHT = ['Right.', 'Yes.', 'You know this one.', 'Smooth.', 'Correct.']

export const Feedback = ({ q, ok, run = 0, note, next, onNext }: { q: Question; ok: boolean; run?: number; note?: string; next: string; onNext: () => void }) => {
  const rule = CONCEPT.get(q.concept)!
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { btn.current?.focus({ preventScroll: true }) }, [q.id])
  const title = ok ? (run >= 3 ? `${run} in a row.` : RIGHT[q.id.length % RIGHT.length]) : 'Not this time.'
  return (
    <section className={`feedback ${ok ? 'ok' : 'miss'} ${showsAnswer(q) ? 'below' : ''}`} aria-live="polite">
      <div>
        {!ok && q.visual && <div className="again"><VisualView v={q.visual} /></div>}
        <h2>{title}</h2>
        {!ok && q.kind !== 'order' && <p><strong>{answerText(q)}</strong></p>}
        <p>{q.why ?? rule.rule}</p>
        <p className="hook"><strong>Remember:</strong> {rule.hook}</p>
        <p className="small">{note && <span>{note}</span>} <HandbookLink page={rule.page} /></p>
      </div>
      <button type="button" className="go" ref={btn} onClick={onNext}>{next}</button>
    </section>
  )
}

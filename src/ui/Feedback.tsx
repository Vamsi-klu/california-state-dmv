import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { Fact } from '../../bank/types.ts'
import { CONCEPT } from '../data'
import type { Question } from '../data'
import { pictureOf } from '../lib/bank'
import { answerText } from '../lib/engine'
import { HandbookLink, SeeLink, VisualView } from './bits'
import { useFresh } from './fresh'
import { showsAnswer } from './QuestionCard'

const RIGHT = ['Right.', 'Yes.', 'You know this one.', 'Smooth.', 'Correct.']

interface Props {
  q: Question
  ok: boolean
  /** What was picked, in words. Missing when the page was reloaded after the answer. */
  given?: string
  run?: number
  note?: string
  /** For questions from the 20 practice tests, what they are about. The others teach one of the 96 rules. */
  fact?: Fact
  children?: ReactNode
  next: string
  onNext: () => void
}
export const Feedback = ({ q, ok, given, run = 0, note, fact, children, next, onNext }: Props) => {
  const rule = fact ? undefined : CONCEPT.get(q.concept)
  const fresh = useFresh()
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { btn.current?.focus({ preventScroll: true }) }, [q.id])
  const picture = pictureOf(q)
  const title = ok ? (run >= 3 ? `${run} in a row.` : RIGHT[q.id.length % RIGHT.length]) : 'Not this time.'
  return (
    <section className={`feedback ${ok ? 'ok' : 'miss'} ${showsAnswer(q) ? 'below' : ''} ${fresh}`} aria-live="polite">
      <div>
        {!ok && picture && <div className="again"><VisualView v={picture} /></div>}
        <h2>{title}</h2>
        {/* On a phone this panel covers the answers, so it names the one picked too. Steps show their right order on the card. */}
        {!ok && given && q.kind !== 'order' && <p className="picked"><span>You picked:</span> {given}</p>}
        {!ok && q.kind !== 'order' && <p className="correct"><span>Right answer:</span> {q.kind === 'pick' ? 'the one shown here' : answerText(q)}</p>}
        <p>{q.why ?? fact?.say ?? rule?.rule}</p>
        {rule && <p className="hook"><strong>Remember:</strong> {rule.hook}</p>}
        {fact?.note && <p className="hook"><strong>Good to know:</strong> {fact.note}</p>}
        {children}
        <p className="small">{note && <span>{note}</span>} {rule && <HandbookLink page={rule.page} />}{fact?.see && <SeeLink see={fact.see} />}</p>
      </div>
      <button type="button" className="go" ref={btn} onClick={onNext}>{next}</button>
    </section>
  )
}

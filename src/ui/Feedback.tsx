import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { Fact } from '../../bank/types.ts'
import { CONCEPT } from '../data'
import type { Question } from '../data'
import { pictureOf } from '../lib/bank'
import { answerText } from '../lib/engine'
import { HandbookLink, SeeLink, StepBack } from './bits'
import { VisualView } from './VisualView'
import { useFresh } from './fresh'
import { Explain, Points } from './Points'
import { showsAnswer } from './QuestionCard'

const RIGHT = ['Right.', 'Yes.', 'You know this one.', 'Smooth.', 'Correct.']

interface Props {
  q: Question
  ok: boolean
  /** What was picked, in words. Missing when the page was reloaded after the answer. */
  given?: string
  run?: number
  note?: string
  /** For questions from the 20 practice tests, what they are about. The others teach one of the plan's rules. */
  fact?: Fact
  children?: ReactNode
  next: string
  onNext: () => void
  /** Goes to the card or question before this one. */
  onBack?: () => void
}
export const Feedback = ({ q, ok, given, run = 0, note, fact, children, next, onNext, onBack }: Props) => {
  const rule = fact ? undefined : CONCEPT.get(q.concept)
  const fresh = useFresh()
  const btn = useRef<HTMLButtonElement>(null), panel = useRef<HTMLElement>(null)
  /* On a small phone a long explanation scrolls inside the panel. The next one starts at its top again. */
  useEffect(() => { btn.current?.focus({ preventScroll: true }); panel.current!.scrollTop = 0 }, [q.id])
  const picture = pictureOf(q)
  const title = ok ? (run >= 3 ? `${run} in a row.` : RIGHT[q.id.length % RIGHT.length]) : 'Not this time.'
  return (
    <section ref={panel} className={`feedback ${ok ? 'ok' : 'miss'} ${showsAnswer(q) ? 'below' : ''} ${fresh}`} aria-live="polite">
      <div id="feedback-body">
        {!ok && picture && <div className="again"><VisualView v={picture} /></div>}
        <h2>{title}</h2>
        {/* On a phone this panel covers the answers, so it names the one picked too. Steps show their right order on the card. */}
        {!ok && given && q.kind !== 'order' && <p className="picked"><span>You picked:</span> {given}</p>}
        {!ok && q.kind !== 'order' && <p className="correct"><span>Right answer:</span> {q.kind === 'pick' ? 'the one shown here' : answerText(q)}</p>}
        {q.why || fact ? <Explain text={q.why ?? fact!.say} /> : rule && <><h3>{rule.title}</h3><Points of={rule.points} /></>}
        {rule && <p className="hook"><strong>Remember:</strong> {rule.hook}</p>}
        {fact?.note && <p className="hook"><strong>Good to know:</strong> {fact.note}</p>}
        {children}
        <p className="small">{note && <span>{note}</span>} {rule && <HandbookLink page={rule.page} />}{fact?.see && <SeeLink see={fact.see} />}</p>
      </div>
      <div className="steps">{onBack && <StepBack onClick={onBack} />}<button type="button" className="go" ref={btn} aria-describedby="feedback-body" onClick={onNext}>{next}</button></div>
    </section>
  )
}

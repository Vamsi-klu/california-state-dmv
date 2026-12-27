import { useState } from 'react'
import { CONCEPT } from '../data'
import type { Visual } from '../data'
import { useTrack } from '../lib/account'
import { answerText, askedThen } from '../lib/engine'
import { HandbookLink, StepBack, useArrows } from './bits'
import { VisualView } from './VisualView'
import { useFresh, useReadFirst } from './fresh'
import { Explain, Points } from './Points'

const moves = (v?: Visual) => v?.t === 'scene' && ['cross', 'round', 'hill'].includes(v.scene.k)

interface Props {
  id: string
  button: string
  onNext: () => void
  /** Goes to the card or question before this one. Null on the very first, where the button is there but off. Leave it out where there is no way back. */
  onBack?: (() => void) | null
  /** Where this card stands, such as "Rule 2 of 4". */
  place?: string
  /** The miss being coached. Leave out when the rule is new. */
  missed?: { q: string; given?: string }
}

/** One rule on one card. When coaching a mistake it starts with what was picked and why that was tempting. */
export const TeachCard = ({ id, button, onNext, onBack, place, missed }: Props) => {
  const [again, setAgain] = useState(0)
  const track = useTrack()
  const fresh = useFresh()
  const heading = useReadFirst()
  useArrows(onBack ?? undefined, onNext)
  const rule = CONCEPT.get(id)!
  const q = missed && askedThen(missed.q, missed.given)
  const visual = q?.visual ?? rule.visual ?? rule.questions.find((x) => x.visual)?.visual
  return (
    <article className="teach">
      <div className="teach-text">
        <div>
          {place && <p className="place-in">{place}</p>}
          <h1 ref={heading} tabIndex={-1}>{rule.title}</h1>
        </div>
        {q && (
          <div className="miss-review">
            <p>{q.q}</p>
            {missed.given && q.kind !== 'order' && <p className="picked"><span>You picked</span> {missed.given}</p>}
            <p className="correct"><span>Right answer</span> {answerText(q)}</p>
            {q.why && <Explain text={q.why} />}
          </div>
        )}
        <Points of={rule.points} />
        <p className="trick">{rule.hook}</p>
        <div className={`actions ${fresh}`}>
          {onBack !== undefined && <StepBack onClick={onBack ?? undefined} />}
          <button type="button" className="go" onClick={onNext}>{button}</button>
        </div>
        <p><HandbookLink page={rule.page} /></p>
      </div>
      {visual && (
        <div className="visual">
          <VisualView v={visual} demo playKey={again} />
          {moves(visual) && <button type="button" className="quiet" onClick={() => { setAgain((n) => n + 1); track('replayed', { rule: id }) }}>Play it again</button>}
        </div>
      )}
    </article>
  )
}

import { useState } from 'react'
import { CONCEPT, QUESTION } from '../data'
import type { Visual } from '../data'
import { useTrack } from '../lib/account'
import { answerText } from '../lib/engine'
import { HandbookLink, VisualView } from './bits'
import { useFresh, useReadFirst } from './fresh'

const moves = (v?: Visual) => v?.t === 'scene' && ['cross', 'round', 'hill'].includes(v.scene.k)

interface Props {
  id: string
  button: string
  onNext: () => void
  /** The miss being coached. Leave out when the rule is new. */
  missed?: { q: string; given?: string }
}

/** One rule on one card. When coaching a mistake it starts with what was picked and why that was tempting. */
export const TeachCard = ({ id, button, onNext, missed }: Props) => {
  const [again, setAgain] = useState(0)
  const track = useTrack()
  const fresh = useFresh()
  const heading = useReadFirst()
  const rule = CONCEPT.get(id)!
  const q = missed && QUESTION.get(missed.q)
  const visual = q?.visual ?? rule.visual ?? rule.questions.find((x) => x.visual)?.visual
  return (
    <article className="teach">
      <div className="teach-text">
        <h1 ref={heading} tabIndex={-1}>{rule.title}</h1>
        {q && (
          <div className="miss-review">
            <p>{q.q}</p>
            {missed.given && q.kind !== 'order' && <p className="picked"><span>You picked</span> {missed.given}</p>}
            <p className="correct"><span>Right answer</span> {answerText(q)}</p>
            {q.why && <p>{q.why}</p>}
          </div>
        )}
        <p>{rule.rule}</p>
        <p className="trick">{rule.hook}</p>
        <div className={`actions ${fresh}`}><button type="button" className="go" onClick={onNext}>{button}</button><HandbookLink page={rule.page} /></div>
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

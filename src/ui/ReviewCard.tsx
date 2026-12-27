import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { CONCEPT } from '../data'
import type { Visual } from '../data'
import { StepBack, useArrows } from './bits'
import { VisualView } from './VisualView'
import { useFresh, useReadFirst } from './fresh'
import { Points } from './Points'

/** Signs, lights and lines are clear when they are small. Scenes with cars are not. */
const small = (v?: Visual) => (v && v.t !== 'scene' ? v : undefined)

interface Props {
  rules: string[]
  /** Where this card stands, such as "Card 5 of 36". */
  place: string
  /** Goes to the card or question before this one. Null on the very first. */
  onBack: (() => void) | null
  /** Seen before: all of it is open, and there is nothing to mark. */
  again?: boolean
  /** The rules marked so far. Missing while only the names are shown. It is kept outside, so a look back does not lose it. */
  unsure?: string[]
  onMark: (unsure: string[]) => void
  onNext: (unsure: string[]) => void
}

/** Four rules to go over. First only their names, to say them from memory. Then what they say, with a mark for the ones that did not come to mind. */
export const ReviewCard = ({ rules, place, onBack, again = false, unsure: marks, onMark, onNext }: Props) => {
  const open = again || marks !== undefined, unsure = marks ?? []
  const heading = useReadFirst()
  const next = () => { if (open) onNext(unsure); else onMark([]) }
  useArrows(onBack ?? undefined, next)
  /* The button that opened the card is gone, so the heading takes over for the keyboard and for screen readers. */
  useEffect(() => { if (open && !again) heading.current?.focus({ preventScroll: true }) }, [open, again, heading])
  const mark = (id: string) => onMark(unsure.includes(id) ? unsure.filter((x) => x !== id) : [...unsure, id])
  return (
    <article className="review">
      <div>
        <p className="place-in">{place}</p>
        <h1 ref={heading} tabIndex={-1}>{again ? 'The rules on this card' : open ? 'Did you have them all?' : 'Say these rules from memory'}</h1>
        {!again && <p>{open ? 'Mark the ones you were not sure of. You get a question on each.' : 'Out loud works best. Then check yourself.'}</p>}
      </div>
      <Recap key={`rules ${open}`}>
        {rules.map((id) => {
          const rule = CONCEPT.get(id)!, picture = small(rule.visual), marked = unsure.includes(id)
          return (
            <li key={id} className={marked ? 'marked' : ''}>
              <div className="recap-top">
                {picture && <div className="recap-picture" aria-hidden="true"><VisualView v={picture} /></div>}
                <h2>{rule.title}</h2>
                {open && !again && <button type="button" className="not-sure" aria-pressed={marked} aria-label={`Not sure: ${rule.title}`} onClick={() => mark(id)}>Not sure</button>}
              </div>
              {open && <><Points of={rule.points} /><p className="trick">{rule.hook}</p></>}
            </li>
          )
        })}
      </Recap>
      <Steps key={`steps ${open}`} onBack={onBack} onNext={next} label={again ? 'Next' : !open ? 'Show the rules' : unsure.length > 1 ? `Ask me about those ${unsure.length}` : unsure.length ? 'Ask me about that one' : 'I knew them all'} />
    </article>
  )
}

/* Their own parts, so that they are new when the rules open. A double tap on "Show the rules" then neither marks a rule nor skips the card. */
const Recap = ({ children }: { children: ReactNode }) => <ul className={`recap ${useFresh()}`}>{children}</ul>
const Steps = ({ onBack, onNext, label }: { onBack: (() => void) | null; onNext: () => void; label: string }) => (
  <div className={`actions ${useFresh()}`}>
    <StepBack onClick={onBack ?? undefined} />
    <button type="button" className="go" onClick={onNext}>{label}</button>
  </div>
)

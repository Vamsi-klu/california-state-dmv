import { useState } from 'react'
import { CONCEPT } from '../data'
import type { Question } from '../data'
import { LESSON_CAP } from '../lib/engine'
import { buzz, play } from '../lib/sound'
import { Back, HandbookLink, Petals, VisualView } from '../ui/bits'
import { Feedback } from '../ui/Feedback'
import { QuestionCard } from '../ui/QuestionCard'

interface Props { ids: string[]; pick: (concept: string) => Question; onProve: (qid: string, ok: boolean) => void; done: { label: string; go: () => void }; onLeave: () => void }
interface Card { id: string; tries: number }

/** Teach one missed rule, then ask a different question about it. Miss it again and it comes back at the end. */
export const Lesson = ({ ids, pick, onProve, done, onLeave }: Props) => {
  const [cards, setCards] = useState<Card[]>(() => ids.slice(0, LESSON_CAP).map((id) => ({ id, tries: 0 })))
  const [total] = useState(cards.length)
  const [q, setQ] = useState<Question>()
  const [result, setResult] = useState<boolean>()
  const [fixed, setFixed] = useState(0)
  const [again, setAgain] = useState(0)
  const card = cards[0]

  if (!card) return (
    <main className="lesson-done">
      {total > 0 && fixed === total && <Petals />}
      <h1>{total === 0 ? 'Nothing to fix' : fixed === total ? 'All fixed' : `${fixed} of ${total} fixed`}</h1>
      <p>{total === 0 ? 'You have no missed rules waiting.' : fixed === total ? 'You got every one of them right on a new question. They come back once more in a later quiz, to make sure they stick.' : 'The rest will be waiting in your next lesson.'}</p>
      <button type="button" className="go" onClick={done.go}>{done.label}</button>
    </main>
  )

  const rule = CONCEPT.get(card.id)!
  const visual = rule.visual ?? rule.questions.find((x) => x.visual)?.visual
  const moves = visual?.t === 'scene' && ['cross', 'round', 'hill'].includes(visual.scene.k)
  const next = () => {
    const rest = cards.slice(1)
    if (result) setFixed((n) => n + 1)
    else if (card.tries < 2) rest.push({ id: card.id, tries: card.tries + 1 })
    setCards(rest); setQ(undefined); setResult(undefined); window.scrollTo(0, 0)
  }
  return (
    <main className="lesson">
      <header>
        <Back onClick={onLeave}>Leave</Back>
        <ol className="cones" aria-label={`${fixed} of ${total} fixed`}>{Array.from({ length: total }, (_, i) => <li key={i} className={i < fixed ? 'fixed' : ''} />)}</ol>
      </header>
      {!q ? (
        <article className="teach">
          <div className="teach-text">
            <h1>{rule.title}</h1>
            <p>{rule.rule}</p>
            <p className="trick">{rule.hook}</p>
            <div className="actions"><button type="button" className="go" onClick={() => { setQ(pick(card.id)); window.scrollTo(0, 0) }}>Got it, test me</button><HandbookLink page={rule.page} /></div>
          </div>
          {visual && <div className="visual"><VisualView v={visual} demo playKey={again} />{moves && <button type="button" className="quiet" onClick={() => setAgain((n) => n + 1)}>Play it again</button>}</div>}
        </article>
      ) : (
        <>
          <QuestionCard key={`${q.id}-${card.tries}`} q={q} result={result} onAnswer={(ok) => { play(ok ? 'right' : 'wrong'); buzz(ok); setResult(ok); onProve(q.id, ok) }} />
          {result !== undefined && <Feedback q={q} ok={result} note={result ? 'Fixed.' : card.tries < 2 ? 'We will come back to this one in a minute.' : 'This one will be back tomorrow.'} next="Next" onNext={next} />}
        </>
      )}
      {!q && done.label !== 'Back home' && <button type="button" className="quiet skip" onClick={done.go}>Skip to today's quiz</button>}
    </main>
  )
}

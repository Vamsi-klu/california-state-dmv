import { useEffect, useRef, useState } from 'react'
import type { Question } from '../data'
import { useTrack } from '../lib/account'
import { LESSON_CAP, newSeed } from '../lib/engine'
import type { ConceptState } from '../lib/engine'
import type { How } from '../lib/signals'
import { buzz, play } from '../lib/sound'
import { Back, Petals, StepBack } from '../ui/bits'
import { Feedback } from '../ui/Feedback'
import { useReadFirst } from '../ui/fresh'
import { QuestionCard } from '../ui/QuestionCard'
import { TeachCard } from '../ui/TeachCard'

interface Props {
  /** Every rule still waiting, worst first. */
  ids: string[]
  concepts: Record<string, ConceptState>
  pick: (concept: string) => Question
  onProve: (qid: string, ok: boolean, given: string, ms: number, how: How) => void
  done: { label: string; go: () => void }
  /** Starts another round when more mistakes are waiting. Passes rules given up in this round so the next round skips them. */
  onMore: (givenUpIds?: string[]) => void
  onLeave: () => void
}
interface Card { id: string; tries: number; missed?: { q: string; given?: string } }

/** Go over one missed rule, then ask a different question about it. Miss it again and it comes back at the end. */
export const Lesson = ({ ids, concepts, pick, onProve, done, onMore, onLeave }: Props) => {
  const card = (id: string, tries: number): Card => ({ id, tries, missed: concepts[id]?.lastMissedQ ? { q: concepts[id].lastMissedQ, given: concepts[id].lastGiven } : undefined })
  const [cards, setCards] = useState<Card[]>(() => ids.slice(0, LESSON_CAP).map((id) => card(id, 0)))
  const [total] = useState(cards.length)
  const [q, setQ] = useState<Question>()
  /** Went back from the question to read the rule again. The question stays the same. */
  const [reading, setReading] = useState(false)
  const [result, setResult] = useState<boolean>()
  const [given, setGiven] = useState('')
  const [fixed, setFixed] = useState(0)
  const [givenUpIds, setGivenUpIds] = useState<string[]>([])
  const [seed, setSeed] = useState(newSeed)
  const now = cards[0]
  const track = useTrack()
  const logged = useRef('')
  useEffect(() => {
    const step = now ? 'started' : 'finished'
    if (!total || logged.current === step) return
    logged.current = step
    if (now) track('coaching_started', { count: total }); else track('coaching_finished', { fixed, total })
  }, [now, total, fixed, track])

  if (!now) {
    const givenUpSet = new Set(givenUpIds)
    const waiting = ids.filter((id) => !givenUpSet.has(id)).length
    return <LessonDone total={total} fixed={fixed} waiting={waiting} done={done} onMore={() => onMore(givenUpIds)} />
  }

  const next = () => {
    const rest = cards.slice(1)
    if (result) setFixed((n) => n + 1)
    else if (now.tries < 2) rest.push(card(now.id, now.tries + 1))
    else setGivenUpIds((list) => (list.includes(now.id) ? list : [...list, now.id]))
    setCards(rest); setQ(undefined); setResult(undefined); setSeed((n) => n + 1); window.scrollTo(0, 0)
  }
  return (
    <main className="lesson">
      <header>
        <Back onClick={onLeave}>Leave</Back>
        <ol className="cones" aria-label={`${fixed} of ${total} fixed`}>{Array.from({ length: total }, (_, i) => <li key={i} className={i < fixed ? 'fixed' : ''} />)}</ol>
      </header>
      {!q || reading
        ? <TeachCard key={`${now.id}-${now.tries}`} id={now.id} missed={now.missed} button={q ? 'Back to the question' : 'Got it, test me'} onNext={() => { if (!q) setQ(pick(now.id)); setReading(false); window.scrollTo(0, 0) }} />
        : (
          <>
            <QuestionCard key={`${q.id}-${now.tries}`} q={q} result={result} seed={seed} onAnswer={(ok, given, ms, how) => { play(ok ? 'right' : 'wrong'); buzz(ok); setResult(ok); setGiven(given); onProve(q.id, ok, given, ms, how) }} />
            {result !== undefined && <Feedback q={q} ok={result} given={given} note={result ? 'Fixed.' : now.tries < 2 ? 'We will come back to this one in a minute.' : 'This one waits for your next coaching session.'} next="Next" onNext={next} />}
            {result === undefined && <div className="step-row"><StepBack onClick={() => { track('rule_opened', { rule: now.id }); setReading(true); window.scrollTo(0, 0) }}>Back to the rule</StepBack></div>}
          </>
        )}
      {!q && done.label !== 'Back home' && <button type="button" className="quiet skip" onClick={() => { track('coaching_skipped'); done.go() }}>Skip coaching for now</button>}
    </main>
  )
}

const LessonDone = ({ total, fixed, waiting, done, onMore }: { total: number; fixed: number; waiting: number; done: Props['done']; onMore: () => void }) => {
  const heading = useReadFirst()
  return (
    <main className="lesson-done">
      {total > 0 && fixed === total && <Petals />}
      <h1 ref={heading} tabIndex={-1}>{total === 0 ? 'Nothing to fix' : fixed === total ? 'All fixed' : `${fixed} of ${total} fixed`}</h1>
      <p>{total === 0 ? 'You have no missed rules waiting.' : fixed === total ? 'You got every one right on a new question. Each comes back in your next test, to make sure it sticks.' : 'The rest will be waiting in your next coaching session.'}</p>
      <div className="actions">
        {waiting > 0 && <button type="button" className="go" onClick={onMore}>Coach me on {waiting} more</button>}
        <button type="button" className={waiting > 0 ? 'quiet' : 'go'} onClick={done.go}>{done.label}</button>
      </div>
    </main>
  )
}

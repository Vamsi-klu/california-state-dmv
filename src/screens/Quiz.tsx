import { useEffect, useRef, useState } from 'react'
import { CONCEPT, QUESTION, TOPIC_NAME } from '../data'
import { BLOCK, DAYS, NO_STOPS, choicesFor, dayNumber, isTest, planFor, reviewCard, reviewCards, reviewRules, sessionOver, shownBefore, shuffle, studyCard } from '../lib/engine'
import type { Session, StopId } from '../lib/engine'
import { useTrack } from '../lib/account'
import { useWatch } from '../lib/signals'
import type { OnAnswer } from '../lib/signals'
import { buzz, play } from '../lib/sound'
import { Back, StepBack, useNumberKeys } from '../ui/bits'
import { VisualView } from '../ui/VisualView'
import { Feedback } from '../ui/Feedback'
import { useFresh, useReadFirst } from '../ui/fresh'
import { HiddenPostcard, Postcard, SideCar } from '../ui/Postcard'
import { QuestionCard } from '../ui/QuestionCard'
import { ReviewCard } from '../ui/ReviewCard'
import { TeachCard } from '../ui/TeachCard'

interface Props {
  session: Session
  reason?: string
  /** Pieces of today's postcard. */
  shown: { shown: number; of: number }
  onStudied: () => void
  /** A review card was gone over, and these of its rules were marked. */
  onReviewed: (rules: string[], unsure: string[]) => void
  onAnswer: OnAnswer
  /** A rest stop came up. */
  onRest: (done: number, left: number) => void
  onNext: () => void
  onFinish: () => void
  onLeave: () => void
}

const runLength = (ses: Session, at = ses.idx) => {
  let n = 0
  for (let i = at; i >= 0 && ses.answers[ses.items[i]]; i--) n++
  return n
}

export const Quiz = (p: Props) => (isTest(p.session) ? <TestRun {...p} /> : <StudyRun {...p} />)

/** One mark on the road for each step that is done: a question while studying, a card in a review. */
const marksOf = (ses: Session): (boolean | undefined)[] => {
  if (ses.kind !== 'review') return ses.items.map((id) => ses.answers[id])
  return Array.from({ length: reviewCards(ses) }, (_, card) => {
    const rules = reviewRules(ses, card), asked = ses.items.filter((id) => rules.includes(QUESTION.get(id)!.concept))
    return asked.length && asked.every((id) => id in ses.answers) ? asked.every((id) => ses.answers[id]) : undefined
  })
}

/**
 * Studying: read four cards, answer four questions, repeat. Reviewing: go over a card with four rules, answer its questions, repeat.
 * "Back" looks at any card or question from this session again.
 */
const StudyRun = ({ session: ses, reason, shown, onStudied, onReviewed, onAnswer, onRest, onNext, onFinish, onLeave }: Props) => {
  const review = ses.kind === 'review', marks = marksOf(ses), total = marks.length, done = marks.filter((m) => m !== undefined).length
  const over = sessionOver(ses)
  const [resting, setResting] = useState(false)
  /** How many steps back from the card or question that is up now. */
  const [back, setBack] = useState(0)
  /** What is marked on the review card that is open. */
  const [marked, setMarked] = useState<{ page: number; unsure: string[] }>()
  const track = useTrack()
  useEffect(() => { if (over) onFinish() }, [over]) // eslint-disable-line
  if (over) return null
  const day = ses.day!
  const card = studyCard(ses)
  const past = shownBefore(ses), again = back ? past[past.length - back] : undefined
  const at = again && 'at' in again ? again.at : ses.idx

  if (resting) return <Rest day={day} done={done} total={total} shown={shown} reason={reason} onGo={() => setResting(false)} onLeave={onLeave} />

  const next = () => {
    /* A review card can have several questions. It is done after the last one. */
    if ((!review || ses.idx + 1 === ses.items.length) && done < total && ses.leg !== NO_STOPS && done % ses.leg === 0) { setResting(true); play('rest'); onRest(done, total - done) }
    onNext()
    window.scrollTo(0, 0)
  }
  const look = (n: number) => {
    const step = past[past.length - n]
    if (n && step && !('at' in step)) for (const rule of 'card' in step ? reviewRules(ses, step.card) : [step.rule]) track('rule_opened', { rule })
    setBack(n)
    window.scrollTo(0, 0)
  }
  const before = back < past.length ? () => look(back + 1) : undefined
  const rule = again ? ('rule' in again ? again.rule : undefined) : card?.rule
  const page = again ? ('card' in again ? again.card : undefined) : reviewCard(ses), four = page === undefined ? [] : reviewRules(ses, page)
  const q = rule || four.length ? undefined : QUESTION.get(ses.items[at])!
  const result = q && ses.answers[q.id]
  const topic = CONCEPT.get(rule ?? four[0] ?? q!.concept)!.topic
  const number = rule ? ses.rules!.indexOf(rule) : at, block = Math.floor(number / BLOCK) * BLOCK
  return (
    <main className="quiz">
      <header className="strip">
        <Postcard day={day} />
        <div className="strip-top"><Back onClick={onLeave}>Leave</Back><span>{TOPIC_NAME[topic]}</span></div>
        <div className="track" role="progressbar" aria-label={review ? 'Cards done' : 'Rules checked'} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          {marks.map((ok, i) => <i key={i} className={ok === undefined ? '' : ok ? 'ok' : 'cone'} style={{ left: `${((i + 0.5) / total) * 100}%` }} />)}
          <div className="mover" style={{ transform: `translateX(${(done / total) * 100}%)` }}><SideCar /></div>
        </div>
      </header>
      {page !== undefined && <ReviewCard key={`${page}${!!again}`} rules={four} place={`Card ${page + 1} of ${total}`} onBack={before ?? null} again={!!again} unsure={!again && marked?.page === page ? marked.unsure : undefined} onMark={(unsure) => setMarked({ page, unsure })} onNext={(unsure) => { if (again) look(back - 1); else { onReviewed(four, unsure); window.scrollTo(0, 0) } }} />}
      {rule
        ? <TeachCard key={rule} id={rule} place={`Rule ${number - block + 1} of ${Math.min(BLOCK, total - block)}`} onBack={before ?? null}
          {...(again ? { button: 'Next', onNext: () => look(back - 1) } : { button: card!.left > 1 ? 'Next rule' : 'Test me on these', onNext: () => { onStudied(); window.scrollTo(0, 0) } })} />
        : q && <>
          <QuestionCard key={q.id} q={q} result={result} onAnswer={(ok, given, ms, how) => { play(ok ? 'right' : 'wrong', runLength(ses)); buzz(ok); onAnswer(ok, given, ms, how) }} />
          {result !== undefined && <Feedback q={q} ok={result} given={ses.given[q.id]} run={runLength(ses, at)} note={result ? undefined : 'This goes into your next coaching session.'} next={!again && sessionOver({ ...ses, idx: at + 1 }) ? (review ? 'Finish revision' : `Finish day ${dayNumber(day)}`) : 'Next'} onNext={again ? () => look(back - 1) : next} onBack={before} />}
          {result === undefined && <div className="step-row"><StepBack onClick={before} /></div>}
        </>}
    </main>
  )
}

const restLine = (done: number, total: number, review: boolean) => {
  const left = total - done
  if (done <= 4) return 'Starting was the hard part, and you already did it.'
  if (left <= 4) return 'One short stretch left. Finish it and today is done.'
  if (done * 2 >= total) return 'More than halfway. Stopping now would take longer to explain than finishing.'
  return `Every ${review ? 'card you do' : 'rule you learn'} uncovers a piece of the postcard.`
}
const Rest = ({ day, done, total, shown, reason, onGo, onLeave }: { day: StopId; done: number; total: number; shown: Props['shown']; reason?: string; onGo: () => void; onLeave: () => void }) => {
  const heading = useReadFirst()
  return (
    <main className="rest">
      <HiddenPostcard day={day} shown={shown.shown} of={shown.of} />
      <div className="rest-text">
        <h1 ref={heading} tabIndex={-1}>{done} down, {total - done} to go</h1>
        <p>{restLine(done, total, planFor(day).kind === 'review')}</p>
        {reason && <p>You are doing this for: <strong>{reason}</strong></p>}
        <div className={`actions ${useFresh()}`}><button type="button" className="go" onClick={onGo}>Keep driving</button><button type="button" className="quiet" onClick={onLeave}>Save and stop here</button></div>
        <p className="small">{planFor(day).place} is postcard {dayNumber(day)} of {DAYS.length}. Your place is saved.</p>
      </div>
    </main>
  )
}

/* Tests look plain on purpose. No hints, no score until the end. */
const TestRun = ({ session: ses, onAnswer, onNext, onFinish, onLeave }: Props) => {
  const total = ses.items.length
  const over = ses.idx >= total
  useEffect(() => { if (over) onFinish() }, [over]) // eslint-disable-line
  if (over) return null
  const q = QUESTION.get(ses.items[ses.idx])!
  return (
    <main className="exam">
      <header><Back onClick={onLeave}>Leave</Back><span>Question {ses.idx + 1} of {total}</span></header>
      <progress max={total} value={ses.idx} aria-label="Test progress" />
      <TestQuestion key={q.id} id={q.id} last={ses.idx + 1 === total} onNext={(ok, given, ms, how) => { if (ses.answers[q.id] === undefined) onAnswer(ok, given, ms, how); onNext(); window.scrollTo(0, 0) }} />
    </main>
  )
}
const TestQuestion = ({ id, last, onNext }: { id: string; last: boolean; onNext: OnAnswer }) => {
  const q = QUESTION.get(id)!
  const [list] = useState(() => (q.kind === 'dial' ? choicesFor(q) : shuffle(choicesFor(q))))
  const [mine, setMine] = useState<number>()
  const [shownAt] = useState(() => performance.now())
  const form = useRef<HTMLFormElement>(null)
  const fresh = useFresh()
  const heading = useReadFirst()
  const watch = useWatch(form, true)
  const choose = (i: number) => { if (mine !== undefined && mine !== i) watch.change(); setMine(i) }
  useNumberKeys(list.length, choose)
  return (
    <form ref={form} className={fresh} data-q={q.id} onSubmit={(e) => { e.preventDefault(); if (mine !== undefined) onNext(list[mine].ok, list[mine].text, Math.round(performance.now() - shownAt), watch.take()) }}>
      <h1 id="question-text" ref={heading} tabIndex={-1}>{q.q}</h1>
      {q.visual && <div className="visual"><VisualView v={q.visual} /></div>}
      <fieldset aria-labelledby="question-text">
        {list.map((c, i) => <label key={c.text}><input type="radio" name="choice" checked={mine === i} onChange={() => choose(i)} />{c.text}</label>)}
      </fieldset>
      <button type="submit" className="go" disabled={mine === undefined}>{last ? 'Finish test' : 'Next question'}</button>
    </form>
  )
}

import { useEffect, useState } from 'react'
import { CONCEPT, QUESTION, TOPIC_NAME } from '../data'
import { DAYS, choicesFor, shuffle } from '../lib/engine'
import type { Session } from '../lib/engine'
import { buzz, play } from '../lib/sound'
import { Back, VisualView } from '../ui/bits'
import { Feedback } from '../ui/Feedback'
import { HiddenPostcard, Postcard, SideCar } from '../ui/Postcard'
import { QuestionCard } from '../ui/QuestionCard'

interface Props { session: Session; reason?: string; onAnswer: (ok: boolean) => void; onNext: () => void; onFinish: () => void; onLeave: () => void }

const runLength = (ses: Session) => {
  let n = 0
  for (let i = ses.idx; i >= 0 && ses.answers[ses.items[i]]; i--) n++
  return n
}

export const Quiz = (p: Props) => (p.session.kind === 'exam' || p.session.day === 7 ? <ExamRun {...p} /> : <DayRun {...p} />)

const DayRun = ({ session: ses, reason, onAnswer, onNext, onFinish, onLeave }: Props) => {
  const total = ses.items.length
  const over = ses.idx >= total
  const [resting, setResting] = useState(false)
  useEffect(() => { if (over) onFinish() }, [over]) // eslint-disable-line
  if (over) return null
  const q = QUESTION.get(ses.items[ses.idx])!
  const result = ses.answers[q.id]
  const answered = Object.keys(ses.answers).length
  const day = ses.day!

  if (resting) return <Rest day={day} done={ses.idx} total={total} reason={reason} onGo={() => setResting(false)} onLeave={onLeave} />

  const next = () => {
    const n = ses.idx + 1
    if (n < total && n % ses.leg === 0) { setResting(true); play('rest') }
    onNext()
    window.scrollTo(0, 0)
  }
  return (
    <main className="quiz">
      <header className="strip">
        <Postcard day={day} />
        <div className="strip-top"><Back onClick={onLeave}>Leave</Back><span>{TOPIC_NAME[CONCEPT.get(q.concept)!.topic]}</span></div>
        <div className="track" role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answered}>
          {ses.items.map((id, i) => <i key={id} className={ses.answers[id] === undefined ? '' : ses.answers[id] ? 'ok' : 'cone'} style={{ left: `${((i + 0.5) / total) * 100}%` }} />)}
          <div className="mover" style={{ left: `${(answered / total) * 100}%` }}><SideCar /></div>
        </div>
      </header>
      <QuestionCard key={q.id} q={q} result={result} onAnswer={(ok) => { play(ok ? 'right' : 'wrong', runLength(ses)); buzz(ok); onAnswer(ok) }} />
      {result !== undefined && <Feedback q={q} ok={result} run={runLength(ses)} note={result ? undefined : 'This goes into your next lesson.'} next={ses.idx + 1 === total ? 'Finish day ' + day : 'Next'} onNext={next} />}
    </main>
  )
}

const restLine = (done: number, total: number) => {
  const left = total - done
  if (done <= 4) return 'Starting was the hard part, and you already did it.'
  if (left <= 4) return 'One short stretch left. Finish it and today is done.'
  if (done * 2 >= total) return 'More than halfway. Stopping now would take longer to explain than finishing.'
  return 'Every one you answer uncovers a piece of the postcard.'
}
const Rest = ({ day, done, total, reason, onGo, onLeave }: { day: Exclude<Session['day'], undefined>; done: number; total: number; reason?: string; onGo: () => void; onLeave: () => void }) => (
  <main className="rest">
    <HiddenPostcard day={day} shown={done} of={total} />
    <div className="rest-text">
      <h1>{done} down, {total - done} to go</h1>
      <p>{restLine(done, total)}</p>
      {reason && <p>You are doing this for: <strong>{reason}</strong></p>}
      <div className="actions"><button type="button" className="go" autoFocus onClick={onGo}>Keep driving</button><button type="button" className="quiet" onClick={onLeave}>Save and stop here</button></div>
      <p className="small">{DAYS[day - 1].place} is postcard {day} of 7. Your place is saved.</p>
    </div>
  </main>
)

/* The practice exam looks plain on purpose. No hints, no score until the end. */
const ExamRun = ({ session: ses, onAnswer, onNext, onFinish, onLeave }: Props) => {
  const total = ses.items.length
  const over = ses.idx >= total
  useEffect(() => { if (over) onFinish() }, [over]) // eslint-disable-line
  if (over) return null
  const q = QUESTION.get(ses.items[ses.idx])!
  return (
    <main className="exam">
      <header><Back onClick={onLeave}>Leave</Back><span>Question {ses.idx + 1} of {total}</span></header>
      <progress max={total} value={ses.idx} aria-label="Exam progress" />
      <ExamQuestion key={q.id} id={q.id} last={ses.idx + 1 === total} onNext={(ok) => { if (ses.answers[q.id] === undefined) onAnswer(ok); onNext(); window.scrollTo(0, 0) }} />
    </main>
  )
}
const ExamQuestion = ({ id, last, onNext }: { id: string; last: boolean; onNext: (ok: boolean) => void }) => {
  const q = QUESTION.get(id)!
  const [list] = useState(() => (q.kind === 'dial' ? choicesFor(q) : shuffle(choicesFor(q))))
  const [mine, setMine] = useState<number>()
  return (
    <form data-q={q.id} onSubmit={(e) => { e.preventDefault(); if (mine !== undefined) onNext(list[mine].ok) }}>
      <h1 id="question-text">{q.q}</h1>
      {q.visual && <div className="visual"><VisualView v={q.visual} /></div>}
      <fieldset aria-labelledby="question-text">
        {list.map((c, i) => <label key={c.text}><input type="radio" name="choice" checked={mine === i} onChange={() => setMine(i)} />{c.text}</label>)}
      </fieldset>
      <button type="submit" className="go" disabled={mine === undefined}>{last ? 'Finish exam' : 'Next question'}</button>
    </form>
  )
}

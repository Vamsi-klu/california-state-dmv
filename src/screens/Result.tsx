import { useEffect, useState } from 'react'
import { CONCEPT, QUESTION, TOPIC_NAME } from '../data'
import { useTrack } from '../lib/account'
import { DAYS, answerText, askedThen, dayNumber, isTest, passed, planFor, sessionScore, topicScores } from '../lib/engine'
import type { Session } from '../lib/engine'
import { mistakesText } from '../lib/share'
import { play } from '../lib/sound'
import { HandbookLink, Petals } from '../ui/bits'
import { useReadFirst } from '../ui/fresh'
import { Explain } from '../ui/Points'
import { Postcard } from '../ui/Postcard'

interface Props { session: Session; /** Mistakes still waiting for coaching. */ waiting: number; onCoach: () => void; onHome: () => void }

export const Result = ({ session: ses, waiting, onCoach, onHome }: Props) => {
  const { right, total, missed } = sessionScore(ses)
  const test = isTest(ses)
  const pass = passed({ right, total })
  const need = Math.ceil(total * 0.8)
  const [copyState, setCopyState] = useState<'' | 'ok' | 'fail'>('')
  const heading = useReadFirst()
  const track = useTrack()
  useEffect(() => { if (!test || pass) play('finish') }, [test, pass])
  const title = test ? (pass ? 'You passed' : 'Not a pass yet') : ses.kind === 'review' ? 'Revision done' : `Day ${dayNumber(ses.day!)} done`
  const line = test
    ? pass
      ? right / total >= 0.9 ? `${right} of ${total}. You needed ${need}. That is a comfortable margin.` : `${right} of ${total}. You needed ${need}. It counts, but build a bigger cushion before the real one.`
      : `${right} of ${total}. You needed ${need}. Better here than at the DMV. Go over your mistakes now while they are fresh.`
    : missed.length ? `${right} of ${total} right on the checks. The ${missed.length === 1 ? 'one' : missed.length} you missed will open your next session.` : `${right} of ${total} right on the checks. A clean run.`
  const topics = test ? topicScores(ses) : []
  const weak = topics[0]
  const copy = async () => { try { await navigator.clipboard.writeText(mistakesText(missed.map((id) => QUESTION.get(id)!.concept))); setCopyState('ok'); track('mistakes_copied', { count: missed.length }) } catch { setCopyState('fail') } }
  return (
    <main className="result">
      {(!test || pass) && <Petals />}
      {ses.day && <figure className="won"><Postcard day={ses.day} /><figcaption>{planFor(ses.day).place}</figcaption></figure>}
      <div className="result-text">
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        <p>{line}</p>
        {ses.day === DAYS[DAYS.length - 1].day && pass && <p>That was the last stop. Book your test while it is fresh.</p>}
        <div className="actions">
          {waiting > 0 && <button type="button" className="go" onClick={onCoach}>Coach me on {waiting === 1 ? 'my mistake' : `my ${waiting} mistakes`}</button>}
          <button type="button" className={waiting > 0 ? 'quiet' : 'go'} onClick={onHome}>{waiting > 0 ? 'Later' : 'Back to the route'}</button>
        </div>
      </div>
      {topics.length > 0 && (
        <section className="missed">
          <h2>{weak.right === weak.total ? 'Strong everywhere' : `Weakest topic: ${TOPIC_NAME[weak.topic].toLowerCase()}`}</h2>
          <ul className="topics">{topics.map((t) => (
            <li key={t.topic}><span>{TOPIC_NAME[t.topic]}</span><i aria-hidden="true"><b className={t.right / t.total >= 0.8 ? '' : 'low'} style={{ width: `${(t.right / t.total) * 100}%` }} /></i><strong>{t.right} of {t.total}</strong></li>
          ))}</ul>
        </section>
      )}
      {missed.length > 0 && (
        <section className="missed">
          <h2>What you missed</h2>
          <ul>{missed.map((id) => { const q = QUESTION.get(id)!; const r = CONCEPT.get(q.concept)!; return (
            <li key={id}>
              <h3>{q.q}</h3>
              {ses.given[id] && q.kind !== 'order' && askedThen(id, ses.given[id]) && <p className="picked"><span>You picked</span> {ses.given[id]}</p>}
              <p className="correct"><span>Right answer</span> {answerText(q)}</p>
              <Explain text={q.why ?? r.hook} />
              <p><HandbookLink page={r.page} /></p>
            </li>
          ) })}</ul>
          <button type="button" className="quiet" onClick={copy}>{copyState === 'ok' ? 'Copied' : 'Copy my mistakes'}</button>
          <span className="sr-only" role="status">{copyState === 'ok' ? 'Mistakes copied to clipboard.' : ''}</span>
          {copyState === 'fail' && <p className="alert" role="alert">Could not copy automatically. Your browser blocked clipboard access.</p>}
        </section>
      )}
    </main>
  )
}

import { useEffect, useState } from 'react'
import { CONCEPT, QUESTION } from '../data'
import { DAYS, answerText, passed, sessionScore } from '../lib/engine'
import type { Session, State } from '../lib/engine'
import { mistakesText } from '../lib/share'
import { play } from '../lib/sound'
import { HandbookLink, Petals } from '../ui/bits'
import { Postcard } from '../ui/Postcard'

export const Result = ({ session: ses, state, onHome }: { session: Session; state: State; onHome: () => void }) => {
  const { right, total, missed } = sessionScore(ses)
  const exam = ses.kind === 'exam' || ses.day === 7
  const pass = passed({ right, total })
  const need = Math.ceil(total * 0.8)
  const [copied, setCopied] = useState(false)
  useEffect(() => { if (!exam || pass) play('finish') }, [exam, pass])
  const title = exam ? (pass ? 'You passed' : 'Not a pass yet') : `Day ${ses.day} done`
  const line = exam
    ? pass
      ? right / total >= 0.9 ? `${right} of ${total}. You needed ${need}. That is a comfortable margin.` : `${right} of ${total}. You needed ${need}. It counts, but build a bigger cushion before the real one.`
      : `${right} of ${total}. You needed ${need}. Better here than at the DMV. Fix the ones below and go again.`
    : missed.length ? `${right} of ${total}. The ${missed.length === 1 ? 'one' : missed.length} you missed will open your next lesson.` : `${right} of ${total}. A clean run. Tomorrow starts with a fresh topic.`
  const copy = async () => { try { await navigator.clipboard.writeText(mistakesText(missed.map((id) => QUESTION.get(id)!.concept))); setCopied(true) } catch { setCopied(false) } }
  return (
    <main className="result">
      {(!exam || pass) && <Petals />}
      {ses.day && (
        <figure className="won"><Postcard day={ses.day} /><figcaption>{DAYS[ses.day - 1].place}</figcaption></figure>
      )}
      <div className="result-text">
        <h1>{title}</h1>
        <p>{line}</p>
        {ses.day === 7 && pass && <p>That is all seven stops. Book your test while it is fresh.</p>}
        <button type="button" className="go" onClick={onHome}>Back to the route</button>
      </div>
      {missed.length > 0 && (
        <section className="missed">
          <h2>What to remember</h2>
          <ul>{missed.map((id) => { const q = QUESTION.get(id)!; const r = CONCEPT.get(q.concept)!; return (
            <li key={id}><h3>{q.q}</h3><p><strong>{answerText(q)}</strong></p><p>{r.hook} <HandbookLink page={r.page} /></p></li>
          ) })}</ul>
          <button type="button" className="quiet" onClick={copy}>{copied ? 'Copied' : 'Copy my mistakes'}</button>
        </section>
      )}
      {!missed.length && state.days[1] && exam && <p className="missed">No mistakes at all.</p>}
    </main>
  )
}

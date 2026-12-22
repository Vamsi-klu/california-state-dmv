import { EXAM_LEN, EXAM_PASS, passed } from '../lib/engine'
import type { State } from '../lib/engine'
import { Back } from '../ui/bits'

/** 2026-12-21 as Dec 21. */
const dayOf = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export const Exam = ({ state, onStart, onResume, onHome }: { state: State; onStart: () => void; onResume: () => void; onHome: () => void }) => {
  const running = state.session?.kind === 'exam'
  const dayOpen = !!state.session && state.session.kind !== 'exam'
  return (
    <main className="page">
      <Back onClick={onHome} />
      <h1>Practice exam</h1>
      <p>{EXAM_LEN} exam-level questions with three choices each. You need {EXAM_PASS} right. No hints and no score until the end. Your weak rules come up more often.</p>
      {dayOpen
        ? <p><strong>Finish the day you started first.</strong> Your place is saved.</p>
        : <div className="actions"><button type="button" className="go" onClick={running ? onResume : onStart}>{running ? `Continue at question ${state.session!.idx + 1}` : 'Start the exam'}</button></div>}
      {state.exams.length > 0 && (
        <section><h2>Your results</h2>
          <table><thead><tr><th>Date</th><th>Score</th><th>Result</th></tr></thead>
            <tbody>{[...state.exams].reverse().map((e, i) => <tr key={i}><td>{dayOf(e.on)}</td><td>{e.right} of {e.total}</td><td>{passed(e) ? 'Pass' : 'Not yet'}</td></tr>)}</tbody></table>
        </section>
      )}
      <section><h2>About the real test</h2>
        <ul className="facts">
          <li>DMV sets the pass mark at 80%.</li>
          <li>DMV does not list the number of questions on its current pages. 36 is the number usually reported for applicants 18 and over. Under 18 it is usually reported as 46.</li>
          <li>You get three attempts before you must apply and pay again.</li>
          <li>Phones, notes and the handbook are not allowed during the test.</li>
          <li>You must start before 4:30 p.m. at a DMV office.</li>
        </ul>
      </section>
    </main>
  )
}

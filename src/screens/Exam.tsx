import { EXAM_LEN, EXAM_PASS, passed } from '../lib/engine'
import type { State } from '../lib/engine'
import { Back } from '../ui/bits'

/** DMV's own pages: how to prepare, and its sample tests. */
const PREPARE = 'https://www.dmv.ca.gov/portal/driver-licenses-identification-cards/preparing-for-knowledge-and-drive-tests/'
const SAMPLES = 'https://www.dmv.ca.gov/portal/driver-education-and-safety/educational-materials/sample-driver-license-dl-knowledge-tests/'

const DAY_FMT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
/** 2026-12-21 as Dec 21. */
const dayOf = (date: string) => DAY_FMT.format(new Date(`${date}T12:00`))

export interface ExamProps {
  state: State
  onStart: () => void
  onResume: () => void
  onHome: () => void
  /** Resumes an open daily session of the plan. */
  onContinue?: () => void
  /** Drops an open practice exam. */
  onDrop?: () => void
}

export const Exam = ({ state, onStart, onResume, onHome, onContinue, onDrop }: ExamProps) => {
  const running = state.session?.kind === 'exam'
  const dayOpen = !!state.session && state.session.kind !== 'exam'
  return (
    <main className="page">
      <Back onClick={onHome} />
      <h1>Practice exam</h1>
      <p>{EXAM_LEN} questions with three choices each. You need {EXAM_PASS} right. No hints and no score until the end. Your weak rules come up more often.</p>
      {dayOpen
        ? <>
          <p><strong>Finish the day you started first.</strong> Your place is saved.</p>
          {onContinue && <div className="actions"><button type="button" className="go" onClick={onContinue}>Keep driving</button></div>}
        </>
        : (
          <div className="actions">
            <button type="button" className="go" onClick={running ? onResume : onStart}>{running ? `Continue at question ${state.session!.idx + 1}` : 'Start the exam'}</button>
            {running && onDrop && <button type="button" className="quiet" onClick={onDrop}>Drop it</button>}
          </div>
        )}
      {state.exams.length > 0 && (
        <section><h2>Your results</h2>
          <table><thead><tr><th>Date</th><th>Score</th><th>Result</th></tr></thead>
            <tbody>{[...state.exams].reverse().map((e, i) => <tr key={i}><td>{dayOf(e.on)}</td><td>{e.right} of {e.total}</td><td>{passed(e) ? 'Pass' : 'Not yet'}</td></tr>)}</tbody></table>
        </section>
      )}
      <section><h2>About the real test</h2>
        <ul className="facts">
          <li>All questions come from the California Driver's Handbook, <a href={PREPARE} target="_blank" rel="noreferrer">DMV says</a>.</li>
          <li>DMV has free <a href={SAMPLES} target="_blank" rel="noreferrer">sample tests</a> with its own questions. Try them after the revision day.</li>
          <li>By law every test asks about <a href="#/rules/a-bacwhat">blood alcohol</a>, <a href="#/rules/y-people">the rights of people on foot</a> and <a href="#/rules/a-flee">fleeing from police</a>. A DMV report from 2002 adds a fourth: <a href="#/rules/a-days">how soon you must report a sale</a>. The tests of the plan and the practice exam have all four.</li>
          <li>DMV sets the pass mark at 80%.</li>
          <li>DMV does not list the number of questions for a first license on its pages. 36 is the number usually reported for applicants 18 and over, and 46 under 18. A DMV reply that someone published in November 2026 says 40 and 45. We could not confirm it. You need 80% either way.</li>
          <li>If you take the test in a language other than English, there is also a separate test on traffic signs.</li>
          <li>You get three attempts before you must apply and pay again.</li>
          <li>Phones, notes and the handbook are not allowed during the test.</li>
          <li>You must start before 4:30 p.m. at a DMV office.</li>
        </ul>
      </section>
    </main>
  )
}

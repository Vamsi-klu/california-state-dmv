import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { RULES } from '../data'
import { DAYS, addDays, currentDay, dayStatus, daysBetween, lessonQueue, openingLesson, passed, pieces, planFor, readiness, solidCount, streak, tripDone } from '../lib/engine'
import type { DayNo, State } from '../lib/engine'
import { useTrack } from '../lib/account'
import type { Account, SyncStatus } from '../lib/account'
import type { Route } from '../lib/hooks'
import { reminderFile } from '../lib/reminders'
import { Gauge } from '../ui/bits'
import { HiddenPostcard, Postcard, SideCar } from '../ui/Postcard'
import { Settings } from './Settings'

interface Props {
  state: State; user: Account; status: SyncStatus; today: string; patch: (p: Partial<State>) => void; drive: () => void; go: (r: Route) => void
  reset: () => void; onLogout: (everywhere: boolean) => Promise<void>; onDeleted: () => void
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const Home = (p: Props) => {
  const { state: s, today, patch } = p
  const [settings, setSettings] = useState(false)
  const track = useTrack()
  const day = currentDay(s)
  const over = tripDone(s)
  const status = dayStatus(s, day, today)
  const fixes = openingLesson(s, today).length
  const waiting = lessonQueue(s, today, true).length
  const ses = s.session
  const midDay = !!ses?.day
  const midExam = ses?.kind === 'exam'
  const run = streak(s.activeDates, today)
  const started = Object.keys(s.concepts).length > 0
  const doneToday = !over && status === 'tomorrow'
  const show: DayNo = doneToday ? ((day - 1) as DayNo) : day

  const headline = over ? 'You drove the whole route' : doneToday ? `Day ${day - 1} is done` : planFor(day).title
  const sub = over ? 'Keep the engine warm until test day'
    : doneToday ? `Tomorrow: ${planFor(day).title}`
      : midDay ? (ses.kind === 'study' ? `${plural(ses.items.length - Object.keys(ses.answers).length, 'rule')} left today` : `Question ${ses.idx + 1} of ${ses.items.length}, right where you left it`)
        : planFor(day).kind === 'test' ? `${DAYS[day - 1].place}, 36 questions, 29 to pass` : `${DAYS[day - 1].place}, 32 rules to learn`

  return (
    <>
      <main className="home">
        <section className="stage">
          <Postcard day={show} />
          <header className="topbar">
            <strong>Permit Road Trip</strong>
            <nav>
              <button type="button" onClick={() => { patch({ sound: !s.sound }); track('setting_changed', { name: 'sound', value: s.sound ? 'off' : 'on' }) }} aria-pressed={s.sound}>{s.sound ? 'Sound on' : 'Sound off'}</button>
              <button type="button" onClick={() => setSettings(true)}>Settings</button>
            </nav>
          </header>
          <div className="gantry">
            <div className="guide-sign">
              {!over && <span className="exit-tab">Day {show} of 7</span>}
              <h1>{headline}</h1>
              <p>{sub}</p>
            </div>
          </div>
          <SideCar className="parked-car" />
        </section>

        <section className="console" aria-label="Start driving">
          <Start {...p} day={day} over={over} doneToday={doneToday} fixes={fixes} waiting={waiting} midDay={midDay} midExam={midExam} started={started} run={run} />
        </section>

        <section className="route-section">
          <h2>Three days to learn, four days of tests</h2>
          <p>After each test you get coached on every question you missed. Everything you learn or answer uncovers a piece of that day's postcard.</p>
          <ol className="route" ref={(el) => { const c = el?.querySelector<HTMLElement>('.here'); if (el && c && !el.dataset.set) { el.dataset.set = '1'; el.scrollLeft = c.offsetLeft - 24 } }}>
            {DAYS.map((d) => {
              const r = s.days[d.day]
              const p = pieces(s, d.day)
              return (
                <li key={d.day} className={r ? 'done' : d.day === day ? 'here' : 'ahead'}>
                  <HiddenPostcard day={d.day} shown={p.shown} of={p.of} name={d.place} />
                  <i className="milestone" aria-hidden="true">{d.day === day && !over && <SideCar />}</i>
                  <h3>{d.title}</h3>
                  <p>{r ? `${r.right} of ${r.total} right` : d.day === day ? (status === 'open' ? 'Today' : 'Opens tomorrow') : `Day ${d.day}`}</p>
                </li>
              )
            })}
          </ol>
        </section>

        <Dash state={s} today={today} run={run} openSettings={() => setSettings(true)} />
        <Why reason={s.reason} onSave={(reason) => { patch({ reason }); track('destination_saved') }} />
        <Remind first={doneToday || over ? addDays(today, 1) : today} count={over ? 3 : 8 - day} />

        <section className="more">
          <h2>When you want extra practice</h2>
          <div>
            <a href="#/notebook"><h3>Mistakes notebook</h3><p>{plural(waiting, 'rule')} to fix, and everything you know so far.</p></a>
            <a href="#/numbers"><h3>Numbers to know</h3><p>32 flip cards for speeds, distances and deadlines.</p></a>
            <a href="#/activity"><h3>Your activity</h3><p>Every answer, page and login on your account.</p></a>
            <a href="#/exam"><h3>Practice exam</h3><p>36 exam-level questions, weighted toward your weak rules.</p></a>
          </div>
        </section>
      </main>
      <footer>
        <p>Rules come from the California Driver's Handbook, California Department of Motor Vehicles, licensed under <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">CC BY-NC 4.0</a>. Questions and explanations are rewritten for practice.</p>
        <p>This is an independent study tool. It is not run or approved by the DMV. Your progress and activity are saved to your account. <a href="https://www.dmv.ca.gov/portal/file/california-driver-handbook-pdf/" target="_blank" rel="noreferrer">Read the official handbook</a></p>
      </footer>
      {settings && <Settings state={s} user={p.user} status={p.status} today={today} patch={patch} reset={p.reset} onLogout={p.onLogout} onDeleted={p.onDeleted} onActivity={() => p.go('activity')} onClose={() => setSettings(false)} />}
    </>
  )
}

const LEGS = [[4, '4 rules', 'about 3 min'], [8, '8 rules', 'about 6 min'], [32, 'All of it', 'about 20 min']] as const

const Start = ({ state: s, patch, drive, go, day, over, doneToday, fixes, waiting, midDay, midExam, started, run }: Props & {
  day: DayNo; over: boolean; doneToday: boolean; fixes: number; waiting: number; midDay: boolean; midExam: boolean; started: boolean; run: number
}) => {
  const test = planFor(day).kind === 'test'
  const track = useTrack()
  if (midExam) return (
    <div className="start"><p className="pep">You have a practice exam in progress.</p>
      <div className="actions"><button type="button" className="go big" onClick={() => go('quiz')}>Continue the exam</button><button type="button" className="quiet" onClick={() => patch({ session: undefined })}>Drop it</button></div></div>
  )
  if (over || doneToday) {
    const coach = waiting > 0
    return (
      <div className="start">
        <p className="pep">{coach ? 'Go over what you missed while it is fresh.' : over ? 'One practice exam a day keeps it fresh. Aim for 33 or more, twice in a row.' : 'That was today\'s drive. Come back tomorrow, or keep the momentum.'}</p>
        <div className="actions">
          {coach ? <button type="button" className="go big" onClick={() => go('fix')}>Coach me on {plural(waiting, 'mistake')}</button>
            : over ? <button type="button" className="go big" onClick={() => go('exam')}>Take a practice exam</button>
              : <button type="button" className="go big" onClick={() => go('numbers')}>Flip a few number cards</button>}
          {!over && <button type="button" className="quiet" onClick={() => patch({ driveAhead: true })}>Open day {day} now</button>}
        </div>
      </div>
    )
  }
  const what = test ? planFor(day).title.toLowerCase() : `day ${day}`
  const label = midDay ? 'Keep driving' : fixes ? `Coach me on ${plural(fixes, 'mistake')}` : `Start ${what}`
  const pep = midDay ? 'You already started. This is the easy part.'
    : fixes ? `Coaching first, built from what you missed. Then ${what}.`
      : test ? 'Exam-level questions with no hints, about 15 minutes. You can stop and your place is saved.'
        : !started ? 'Not in the mood? Do four rules. You can stop after that.'
          : run > 1 ? `${run} days in a row. Four rules keep it going.` : 'Four rules still count as a day.'
  return (
    <div className="start">
      <p className="pep">{pep}</p>
      {!test && (
        <div>
          <p id="leg-label">How much do you have in you right now?</p>
          <div className="legs" role="radiogroup" aria-labelledby="leg-label">
            {LEGS.map(([n, a, b]) => <label key={n}><input type="radio" name="leg" checked={s.leg === n} onChange={() => { patch({ leg: n }); track('setting_changed', { name: 'session size', value: a }) }} /><span><b>{a}</b><small>{b}</small></span></label>)}
          </div>
        </div>
      )}
      <div className="actions"><button type="button" className="go big" onClick={drive}>{label}</button></div>
    </div>
  )
}

const READY: Record<ReturnType<typeof readiness>, string> = {
  start: 'The needle moves as you get rules right.',
  building: 'Good progress. Keep going until you pass a practice test.',
  close: 'Close. Two tests in a row at 33 or better means you are ready.',
  ready: 'You are ready. Go and book it.',
}

const Dash = ({ state: s, today, run, openSettings }: { state: State; today: string; run: number; openSettings: () => void }) => {
  const known = solidCount(s)
  const left = s.testDate ? daysBetween(today, s.testDate) : undefined
  const quizzes = DAYS.filter((d) => !s.days[d.day]).length
  const best = s.exams.reduce((m, e) => Math.max(m, e.right / e.total), 0)
  return (
    <section className="dash">
      <div className="dial-block">
        <Gauge value={known} max={RULES.length} />
        <h2>{known} of {RULES.length} rules known</h2>
        <p>{READY[readiness(s)]}</p>
      </div>
      <dl>
        <div><dt>Days in a row</dt><dd>{run}</dd></div>
        <div><dt>Best test score</dt><dd>{best ? `${Math.round(best * 100)}%` : 'None yet'}</dd></div>
        <div><dt>Test day</dt><dd>{left === undefined ? <button type="button" className="quiet" onClick={openSettings}>Set the date</button> : left > 0 ? `${plural(left, 'day')} away` : left === 0 ? 'Today. You have got this.' : 'How did it go?'}</dd></div>
        {left !== undefined && left >= 0 && left < quizzes && !s.driveAhead && <div className="warn"><dt>Tight schedule</dt><dd>{plural(quizzes, 'day')} of the plan left. Turn on "Drive ahead" in settings to do more than one a day.</dd></div>}
        {s.exams.length > 0 && !s.exams.some(passed) && <div><dt>Pass mark</dt><dd>80%</dd></div>}
      </dl>
    </section>
  )
}

const Why = ({ reason, onSave }: { reason?: string; onSave: (r?: string) => void }) => {
  /* Without a place there is always a form. One can also arrive from another device while this page is open. */
  const [editing, setEditing] = useState(false)
  const edit = editing || !reason
  const input = useRef<HTMLInputElement>(null)
  const save = () => { const v = input.current!.value.trim(); onSave(v || undefined); setEditing(false) }
  return (
    <section className="why">
      <h2>{edit ? 'Where will you drive first?' : 'First drive with your license'}</h2>
      {edit ? (
        <form onSubmit={(e) => { e.preventDefault(); save() }}>
          <p>Name one place. We will remind you of it when you feel like stopping.</p>
          <div><input ref={input} defaultValue={reason} maxLength={80} placeholder="Lake Tahoe with my friends" aria-label="Where you will drive first" /><button type="submit" className="go">Save</button></div>
        </form>
      ) : <Destination onEdit={() => setEditing(true)}>{reason}</Destination>}
    </section>
  )
}
const Destination = ({ children, onEdit }: { children: ReactNode; onEdit: () => void }) => (
  <div className="destination"><p>{children}</p><button type="button" className="quiet" onClick={onEdit}>Change</button></div>
)

const Remind = ({ first, count }: { first: string; count: number }) => {
  const [time, setTime] = useState('19:00')
  const [saved, setSaved] = useState(false)
  const track = useTrack()
  const get = () => {
    const url = URL.createObjectURL(new Blob([reminderFile(first, count, time, location.origin + '/')], { type: 'text/calendar' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'permit-road-trip.ics' })
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setSaved(true)
    track('reminder_saved', { time })
  }
  return (
    <section className="remind">
      <h2>Get a nudge every day</h2>
      <p>Pick a time you are usually on your phone anyway. This adds {plural(count, 'alert')} to your calendar.</p>
      <div><input type="time" value={time} onChange={(e) => { setTime(e.target.value || '19:00'); setSaved(false) }} aria-label="Reminder time" /><button type="button" className="go" onClick={get}>Add to my calendar</button></div>
      {saved && <p role="status">Saved as permit-road-trip.ics. Open that file to add the alerts.</p>}
    </section>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { RULES } from '../data'
import { DAYS, NO_STOPS, addDays, bestTest, currentDay, dayDone, dayNumber, dayStatus, daysBetween, lastDone, lessonQueue, openingLesson, passedTest, pieces, planFor, readiness, solidCount, streak, tripDone, unread } from '../lib/engine'
import type { DayPlan, State } from '../lib/engine'
import { useTrack } from '../lib/account'
import { missedFacts, tally } from '../lib/bank'
import type { Loaded } from '../lib/bank'
import type { Route } from '../lib/hooks'
import { testWhen } from '../lib/instructor'
import type { Forecast, Instructor } from '../lib/instructor'
import { EARLY, between, pct } from '../lib/say'
import { reminderFile } from '../lib/reminders'
import { Gauge } from '../ui/bits'
import { HiddenPostcard, Postcard, SideCar } from '../ui/Postcard'

interface Props {
  state: State; today: string; patch: (p: Partial<State>) => void; drive: () => void; go: (r: Route) => void
  ins: Instructor & { forecast?: Forecast }; bank?: Loaded
  onSettings: () => void; onDropExam: () => void
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** Days that the plan still takes. New rules for days that were finished before fit in with the others. */
const daysLeft = (s: State): number => DAYS.filter((d) => !s.days[d.day]).length

export const Home = (p: Props) => {
  const { state: s, today, patch } = p
  const track = useTrack()
  const ses = s.session
  /* What is open comes first. A day that got new rules counts as read before its last questions are answered. */
  const day = ses?.day ?? currentDay(s)
  const over = !ses?.day && tripDone(s)
  const status = dayStatus(s, day, today)
  const fixes = openingLesson(s, today).length
  const waiting = lessonQueue(s, today, true).length
  const midDay = !!ses?.day
  const midExam = ses?.kind === 'exam'
  const run = streak(s.activeDates, today)
  const started = Object.keys(s.concepts).length > 0
  const doneToday = !over && !midDay && status === 'tomorrow'
  const show = (doneToday && lastDone(s)) || day
  const plan = planFor(day), piece = pieces(s, day)
  /* Rules or cards still to do today. The one whose question is up is not done yet. */
  const left = ses?.kind === 'study' ? ses.items.length - Object.keys(ses.answers).length : piece.of - piece.shown + (ses?.kind === 'review' && ses.idx < ses.items.length && ses.answers[ses.items[ses.idx]] === undefined ? 1 : 0)
  const bankStats = useMemo(() => (p.bank ? { tally: tally(s, p.bank.facts), missed: missedFacts(p.bank, s).length } : undefined), [p.bank, s])
  const routeList = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = routeList.current
    if (!el || el.dataset.set) return
    const id = requestAnimationFrame(() => {
      const c = el.querySelector<HTMLElement>('.here')
      if (c) { el.dataset.set = '1'; el.scrollLeft = c.offsetLeft - 24 }
    })
    return () => cancelAnimationFrame(id)
  }, [])

  const headline = over ? 'You drove the whole route' : doneToday ? `Day ${dayNumber(show)} is done` : plan.title
  const sub = over ? 'Keep the engine warm until test day'
    : doneToday ? `Tomorrow: ${plan.title}`
      : midDay ? (ses.kind !== 'test' ? (left ? `${plural(left, ses.kind === 'study' ? 'rule' : 'card')} left today` : 'All answered, one tap to finish') : `Question ${ses.idx + 1} of ${ses.items.length}, right where you left it`)
        : `${plan.place}, ${plan.kind === 'test' ? '36 questions, 29 to pass' : plan.kind === 'review' ? `all ${RULES.length} rules on ${left} cards` : `${plural(left, s.days[day] ? 'new rule' : 'rule')} to learn`}`

  return (
    <>
      <main className="home">
        <section className="stage">
          <Postcard day={show} />
          <div className="gantry">
            <div className="guide-sign">
              {!over && <span className="exit-tab">Day {dayNumber(show)} of {DAYS.length}</span>}
              <h1>{headline}</h1>
              <p>{sub}</p>
            </div>
          </div>
          <SideCar className="parked-car" />
        </section>

        <section className="console" aria-label="Start driving">
          <Start {...p} plan={plan} left={left} over={over} doneToday={doneToday} fixes={fixes} waiting={waiting} midDay={midDay} midExam={midExam} started={started} run={run} />
        </section>

        <Seat ins={p.ins} started={started} when={testWhen(s, today)} go={p.go} />
        <Library bank={p.bank} stats={bankStats} state={s} />

        <section className="route-section">
          <h2>Three days to learn, one to revise, four days of tests</h2>
          <p>After each test you get coached on every question you missed. Everything you learn or answer uncovers a piece of that day's postcard.</p>
          <ol className="route" tabIndex={0} aria-label="Eight-day route" ref={routeList}>
            {DAYS.map((d) => {
              const r = s.days[d.day], now = d.day === ses?.day, done = !now && dayDone(s, d.day)
              const p = pieces(s, d.day)
              return (
                <li key={d.day} className={done ? 'done' : d.day === day ? 'here' : 'ahead'}>
                  <HiddenPostcard day={d.day} shown={p.shown} of={p.of} name={d.place} />
                  <i className="milestone" aria-hidden="true">{d.day === day && !over && <SideCar />}</i>
                  <h3>{d.title}</h3>
                  <p>{r && done ? `${r.right} of ${r.total} right` : now ? 'Today' : r ? plural(unread(s, d.day).length, 'new rule') : d.day === day ? (status === 'open' ? 'Today' : 'Opens tomorrow') : `Day ${dayNumber(d.day)}`}</p>
                </li>
              )
            })}
          </ol>
        </section>

        <Dash state={s} bank={p.bank} stats={bankStats} today={today} run={run} openSettings={p.onSettings} />
        <Why reason={s.reason} onSave={(reason) => { patch({ reason }); track('destination_saved') }} />
        <Remind first={doneToday || over ? addDays(today, 1) : today} today={today} count={over ? 3 : Math.max(1, daysLeft(s))} />

        <section className="more">
          <h2>When you want extra practice</h2>
          <div>
            <a href="#/rules"><h3>Rule book</h3><p>All {RULES.length} rules as short bullet points, with a search.</p></a>
            <a href="#/notebook"><h3>Mistakes notebook</h3><p>{plural(waiting + (bankStats?.missed ?? 0), 'thing')} to fix, and what you know so far.</p></a>
            <a href="#/numbers"><h3>Numbers to know</h3><p>Flip cards for speeds, distances and deadlines.</p></a>
            <a href="#/activity"><h3>Your activity</h3><p>Every answer, page and login on your account.</p></a>
            <a href="#/exam"><h3>Practice exam</h3><p>36 questions, weighted toward your weak rules.</p></a>
          </div>
        </section>
      </main>
      <footer>
        <p>Rules come from the California Driver's Handbook, California Department of Motor Vehicles, licensed under <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">CC BY-NC 4.0</a>. Questions and explanations are rewritten for practice.</p>
        <p>Your instructor learns from how you answer in this app, such as time and changes of mind. It uses no camera, microphone or location. <a href="#/dashboard">See, pause or erase it</a></p>
        <p>Vercel, which hosts this app, counts page views with your city, but without your name or answers. <a href="#/dashboard">See what it counts, at the end of your dashboard</a></p>
        <p>This is an independent study tool. It is not run or approved by the DMV. Your progress and activity are saved to your account. <a href="https://www.dmv.ca.gov/portal/file/california-driver-handbook-pdf/" target="_blank" rel="noreferrer">Read the official handbook</a></p>
      </footer>
    </>
  )
}

/** The passenger seat: what the instructor thinks right now, and the way in. */
const Seat = ({ ins, started, when, go }: { ins: Props['ins']; /** Has answered something before. */ started: boolean; when: string; go: Props['go'] }) => {
  const { mind, error } = ins
  const n = mind?.brain.n ?? 0
  /* Avoid evaluating the lazy forecast getter (which runs exam Monte Carlo draws) until enough answers exist to show it. */
  const f = n >= EARLY ? ins.forecast : undefined
  const known = !!f
  /* After an update it reads all answers again, and that can take some seconds. Until then the count would be wrong. */
  const reading = !mind && started
  return (
    <section className="seat">
      <div className="seat-odds">{reading ? <><strong aria-hidden="true">…</strong><span>{error ? 'no forecast right now' : 'getting your forecast ready'}</span></> : known ? <><strong>{pct(f.pass)}</strong><span>chance to pass {when}</span></> : <><strong>{Math.min(n, EARLY)} of {EARLY}</strong><span>answers until a solid forecast</span></>}</div>
      <div>
        <h2>Drive with your instructor</h2>
        <p>{error ?? (known ? `Most likely ${between(f.low, f.high)} if you stopped practicing now, so every drive can lift it.`
          : 'It picks every question for you, learns from how you answer, and plans for your test day.')}{!error && ' Ten questions take about 3 minutes.'}</p>
        <div className="actions"><button type="button" className="go" onClick={() => go('drive')}>{n || reading ? 'Take the wheel' : 'Meet your instructor'}</button><a href="#/dashboard">See what it knows about you</a></div>
      </div>
    </section>
  )
}

type BankStats = { tally: ReturnType<typeof tally>; missed: number }

/** The way into the 18 topics and the 20 practice tests. */
const Library = ({ bank, stats, state: s }: { bank?: Loaded; stats?: BankStats; state: State }) => {
  const t = stats?.tally, missed = stats?.missed ?? 0, runs = Object.keys(s.runs ?? {}).length
  return (
    <section className="library">
      <h2>All 20 practice tests, by topic</h2>
      <p>{!t || !t.known && !missed ? 'Every question from the 20 California practice tests, reworded, checked against the handbook and sorted into 18 topics.'
        : `${t.known} of ${bank!.facts.length} facts known${missed ? `, ${missed} to fix` : ''}${runs ? `, ${runs} of 20 tests done` : ''}.`}</p>
      <a className="go" href="#/topics">{t && (t.known || missed) ? 'Pick a topic or a test' : 'Look at the topics'}</a>
    </section>
  )
}

/** How long a sitting can be: a few rules, a few cards on the revision day, or everything that is left. */
const legsFor = (review: boolean, left: number): [State['leg'], string, string][] => {
  /* A card of the revision day has four rules to read. A long sitting goes a little faster. What is left never takes less than the same number on its own. */
  const [each, long] = review ? [1.5, 1.3] : [0.75, 0.63], time = (n: number, per = each) => { const minutes = n * per; return `about ${minutes < 20 ? Math.max(1, Math.round(minutes)) : Math.round(minutes / 5) * 5} min` }
  const what = review ? 'cards' : 'rules'
  return [[4, `4 ${what}`, time(4)], [8, `8 ${what}`, time(8)], [NO_STOPS, 'All of it', time(1, Math.max(left * long, Math.min(left, 8) * each))]]
}

const Start = ({ state: s, patch, drive, go, onDropExam, plan, left, over, doneToday, fixes, waiting, midDay, midExam, started, run }: Props & {
  plan: DayPlan; /** Rules or cards still to do today. */ left: number; over: boolean; doneToday: boolean; fixes: number; waiting: number; midDay: boolean; midExam: boolean; started: boolean; run: number
}) => {
  const { day, kind } = plan, test = kind === 'test', number = dayNumber(day)
  const track = useTrack()
  if (midExam) return (
    <div className="start"><p className="pep">You have a practice exam in progress.</p>
      <div className="actions"><button type="button" className="go big" onClick={() => go('quiz')}>Continue the exam</button><button type="button" className="quiet" onClick={onDropExam}>Drop it</button></div></div>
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
          {!over && <button type="button" className="quiet" onClick={() => patch({ driveAhead: true })}>Open day {number} now</button>}
        </div>
      </div>
    )
  }
  const what = kind === 'study' ? `day ${number}` : plan.title.toLowerCase()
  const label = midDay ? 'Keep driving' : fixes ? `Coach me on ${plural(fixes, 'mistake')}` : `Start ${what}`
  const pep = midDay ? 'You already started. This is the easy part.'
    : fixes ? `Coaching first, built from what you missed. Then ${what}.`
      : test ? 'Like the real test: three choices and no hints, about 15 minutes. You can stop and your place is saved.'
        : kind === 'review' ? 'Nothing new today. Say four rules from memory, check them, and get asked about the ones you forgot.'
        : s.days[day] ? `You finished this day before. ${plural(left, 'rule')} ${left === 1 ? 'is' : 'are'} new, added from the DMV handbook.`
        : !started ? 'Not in the mood? Do four rules. You can stop after that.'
          : run > 1 ? `${run} days in a row. Four rules keep it going.` : 'Four rules still count as a day.'
  return (
    <div className="start">
      <p className="pep">{pep}</p>
      {!test && (
        <div>
          <p id="leg-label">How much do you have in you right now?</p>
          <div className="legs" role="radiogroup" aria-labelledby="leg-label">
            {legsFor(kind === 'review', left).map(([n, a, b]) => <label key={n}><input type="radio" name="leg" checked={s.leg === n} onChange={() => { patch({ leg: n }); track('setting_changed', { name: 'session size', value: a }) }} /><span><b>{a}</b><small>{b}</small></span></label>)}
          </div>
        </div>
      )}
      <div className="actions"><button type="button" className="go big" onClick={drive}>{label}</button></div>
    </div>
  )
}

const READY: Record<ReturnType<typeof readiness>, string> = {
  start: 'The needle moves as you get them right.',
  building: 'Good progress. Keep going until you pass a practice test.',
  close: 'Close. Two tests in a row at 33 or better means you are ready.',
  ready: 'You are ready. Go and book it.',
}

const PASSED = 'You passed a test. The more of these you know, the safer it gets.'

const Dash = ({ state: s, bank, stats, today, run, openSettings }: { state: State; bank?: Loaded; stats?: BankStats; today: string; run: number; openSettings: () => void }) => {
  const known = solidCount(s)
  const left = s.testDate ? daysBetween(today, s.testDate) : undefined
  const days = daysLeft(s)
  const best = bestTest(s), pass = passedTest(s), ready = readiness(s)
  return (
    <section className="dash">
      <div className="dial-block">
        <Gauge value={known} max={RULES.length} />
        <h2>{known} of {RULES.length} rules known</h2>
        <p>These are the rules of the plan. {ready === 'building' && pass ? PASSED : READY[ready]}</p>
      </div>
      <dl>
        <div><dt>Days in a row</dt><dd>{run}</dd></div>
        <div><dt>Best test score</dt><dd>{best === undefined ? 'None yet' : `${Math.round(best * 100)}%`}</dd></div>
        {bank && stats && <div><dt>Facts from the 20 tests</dt><dd>{stats.tally.known} of {bank.facts.length} known</dd></div>}
        <div><dt>Test day</dt><dd>{left === undefined ? <button type="button" className="quiet" onClick={openSettings}>Set the date</button> : left > 0 ? `${plural(left, 'day')} away` : left === 0 ? 'Today. You have got this.' : <>How did it go? <button type="button" className="quiet" onClick={openSettings}>Set a new date</button></>}</dd></div>
        {left !== undefined && left >= 0 && left < days && !s.driveAhead && <div className="warn"><dt>Tight schedule</dt><dd>{plural(days, 'day')} of the plan left. Turn on "Drive ahead" in settings to do more than one a day.</dd></div>}
        {best !== undefined && !pass && <div><dt>Pass mark</dt><dd>80%</dd></div>}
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
          <div><input ref={input} name="reason" autoComplete="off" defaultValue={reason} maxLength={80} placeholder="Lake Tahoe with my friends" aria-label="Where you will drive first" /><button type="submit" className="go">Save</button></div>
        </form>
      ) : <Destination onEdit={() => setEditing(true)}>{reason}</Destination>}
    </section>
  )
}
const Destination = ({ children, onEdit }: { children: ReactNode; onEdit: () => void }) => (
  <div className="destination"><p>{children}</p><button type="button" className="quiet" onClick={onEdit}>Change</button></div>
)

const Remind = ({ first, today, count }: { first: string; today: string; count: number }) => {
  const [time, setTime] = useState('19:00')
  const [saved, setSaved] = useState(false)
  const track = useTrack()
  const get = () => {
    const [h, m] = time.split(':').map(Number)
    const now = new Date()
    const start = first === today && now.getHours() * 60 + now.getMinutes() >= h * 60 + m ? addDays(first, 1) : first
    const url = URL.createObjectURL(new Blob([reminderFile(start, count, time, location.origin + '/')], { type: 'text/calendar' }))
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

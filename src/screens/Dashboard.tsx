import { useEffect, useMemo, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import type { Mind, Point } from '../brain/mind'
import { CONCEPT, QUESTION } from '../data'
import { currentSpeaker } from '../lib/account'
import type { Loaded } from '../lib/bank'
import { EXAM_LEN, EXAM_PASS } from '../lib/engine'
import type { State } from '../lib/engine'
import { testWhen } from '../lib/instructor'
import type { Instructor } from '../lib/instructor'
import type { Signal } from '../lib/signals'
import { Back } from '../ui/bits'
import { Bar, Drop, Equalizer, Layer, Numbers, PassLine, RangeTrack, SaidTrack, Speedo, TestColumns } from '../ui/charts/Charts'
import { EARLY, ago, between, count, pct, points, two } from '../lib/say'
import { ENOUGH, GROUPS, beforeToday, fading, habitReport, modelReport, nextSteps, openPoints, passesToExpect, saidAndCame, strategies, topicRows, traits, tryout } from '../ui/charts/insight'
import type { Exam, Finding, HabitReport, NextStep, Strategies, Trait } from '../ui/charts/insight'
import { everything, noticed } from '../ui/charts/signalText'
import { EXPERT_TEXT, HABIT_TEXT, LASTS_TEXT, MOVE_TEXT } from '../ui/charts/words'
import './dashboard.css'

export interface DashboardProps {
  instructor: Instructor
  /** Missing while it loads. `bankError` says why it could not. */
  bank?: Loaded
  bankError?: string
  onRetry?: () => void
  state: State
  today: string
  onDrive: () => void
  onPause: (paused: boolean) => void
  onErase: () => Promise<void>
  /** Flushes unsent signals before downloading the CSV spreadsheet. */
  onBeforeDownload?: () => Promise<unknown>
  onHome: () => void
}

/** The time, refreshed often enough for "2 minutes ago" and for memories that fade. */
const useNow = (every = 20_000): number => {
  const [now, set] = useState(Date.now)
  useEffect(() => { const id = setInterval(() => { if (document.visibilityState === 'visible') set(Date.now()) }, every); return () => clearInterval(id) }, [every])
  return now
}
/** The end of a line that runs from now to the test. */
const WHEN: Record<string, string> = { today: 'Today', tomorrow: 'Tomorrow', 'on test day': 'Test day', 'in a week': 'In a week' }
const and = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const lower = (s: string) => s[0].toLowerCase() + s.slice(1)

export const Dashboard = (p: DashboardProps) => {
  const { instructor: { mind, error }, bank, bankError, onRetry, onHome } = p
  if (mind && bank) return <Live {...p} mind={mind} bank={bank} />
  const problem = !bank && bankError ? `The questions did not load. ${bankError}` : error && `Your instructor could not start. ${error}`
  return (
    <main className="page dashboard">
      <Back onClick={onHome} />
      <h1>Your dashboard</h1>
      {problem ? <><p className="alert" role="alert">{problem}</p><div className="actions"><button type="button" className="go" onClick={() => (!bank && onRetry ? onRetry() : location.reload())}>Try again</button></div></> : <p role="status">Your instructor is starting the engine</p>}
    </main>
  )
}

const Live = ({ instructor, mind, bank, state, today, onDrive, onPause, onErase, onBeforeDownload, onHome }: DashboardProps & { mind: Mind; bank: Loaded }) => {
  const { tick, test, recent, paused } = instructor
  const clock = useNow(20_000)
  const examClock = useNow(300_000)
  const now = Math.max(clock, mind.brain.sitting.last)
  const examNow = useMemo(() => Math.max(examClock, mind.brain.sitting.last), [examClock, tick, mind]) // eslint-disable-line
  const { brain } = mind
  const { n } = brain
  const cachedForecast = n > 0 ? instructor.forecast : undefined
  const v = useMemo(() => {
    if (!n) return null
    const day = cachedForecast?.tests ? cachedForecast : brain.exam(test, EXAM_PASS)
    const open = openPoints(mind, test, day.score)
    return {
      day,
      now: brain.exam(examNow, EXAM_PASS),
      next: nextSteps(mind, test, day.score, open),
      topics: topicRows(mind, test, day.score, open),
      fading: fading(mind, examNow, test),
      habits: habitReport(mind.habits),
      traits: traits(brain),
    }
  }, [n, mind, brain, tick, examNow, test, cachedForecast])
  const [plansOpen, setPlansOpen] = useState(false)
  const [netsOpen, setNetsOpen] = useState(false)
  const plans = useMemo(() => (n > 0 && (plansOpen || netsOpen) ? strategies(mind, examNow, test) : undefined), [n, plansOpen, netsOpen, mind, tick, examNow, test])
  const topic = (t: number) => bank.topics[t]?.name ?? ''
  const fact = (i: number) => { const { id } = mind.course.units[i]; return bank.fact.get(id)?.say ?? CONCEPT.get(id)?.title ?? id }
  const when = testWhen(state, today)
  return (
    <main className="page dashboard">
      <Back onClick={onHome} />
      <h1>Your dashboard</h1>
      <p className="live"><i />{n ? `Live. It follows every answer. The last one was ${ago(now - brain.sitting.last)}.` : 'Live. It follows every answer.'}</p>
      {paused && <p className="paused">Measuring is paused. Your instructor only sees what you answer and when, not how.</p>}
      <WillIPass n={n} day={v?.day} now={v?.now} line={mind.line} at={now} when={when} past={!!state.testDate} onDrive={onDrive} />
      {v && <>
        <Next steps={v.next} topic={topic} onDrive={onDrive} />
        <section>
          <h2>Where the points are</h2>
          <p>How many of the {EXAM_LEN} points are still open, by topic.</p>
          <TopicList rows={v.topics} name={topic} id={(t) => bank.topics[t].id} />
          <h3>About to fade</h3>
          {v.fading.length ? <>
            <p className="under">You know these now. If they never come back, you may not know them {when}.</p>
            <ul className="fading">{v.fading.map((f) => <li key={f.unit}><p>{fact(f.unit)}</p><Drop from={f.now} to={f.later} /><p className="ends"><span>{WHEN[when]} {pct(f.later)}</span><span>Now {pct(f.now)}</span></p></li>)}</ul>
          </> : <p className="under">Nothing you know is about to fade.</p>}
        </section>
        <Tests exam={v.now} />
        <Learning traits={v.traits} report={v.habits} mind={mind} />
        <section className="hood">
          <h2>Under the hood</h2>
          <p>How your instructor makes its choices. You do not need any of this to pass.</p>
          <Plans plans={plans} open={plansOpen} onOpenChange={setPlansOpen} />
          <Models mind={mind} />
          <Networks plans={plans} open={netsOpen} onOpenChange={setNetsOpen} memory={brain.h} />
          <Signals recent={recent} bank={bank} now={now} />
        </section>
      </>}
      <YourData n={n} paused={paused} onPause={onPause} onErase={onErase} onBeforeDownload={onBeforeDownload} />
    </main>
  )
}

/* ---------- 1. Will I pass? ---------- */

const WillIPass = ({ n, day, now, line, at, when, past, onDrive }: { n: number; day?: Exam; now?: Exam; line: Point[]; at: number; when: string; /** A saved test date is over. Only looked at when `when` is a week ahead. */ past: boolean; onDrive: () => void }) => {
  if (!n || !day || !now) return (
    <section className="cluster empty" aria-label="Will you pass?">
      <Speedo />
      <div className="lead">
        <h2>No forecast yet</h2>
        <p>Answer a few questions and the needle starts to move. After about {EARLY} answers it means something.</p>
        <button type="button" className="go" onClick={onDrive}>Drive with your instructor</button>
      </div>
    </section>
  )
  const before = beforeToday(line, at)
  /* The line ends at this moment, with the same number as above. */
  const until = [...line.filter((p) => p.n < n), { ...day, n, at }]
  return (
    <section>
      <div className="cluster" role="group" aria-label="Will you pass?">
        <Speedo value={day.pass} low={day.low} high={day.high} />
        <div className="lead">
          <h2>Chance to pass {when}</h2>
          <strong className="big-number">{pct(day.pass)}</strong>
          <p>Likely {between(day.low, day.high)}, the yellow band. That is if you stopped practicing now. Every drive can lift it.</p>
          {before && <p>{before.first ? 'After your first answers' : 'Before today'} it was {pct(before.pass)}.</p>}
        </div>
        <dl>
          <div><dt>If you took it now</dt><dd>{pct(now.pass)}<small>Likely {between(now.low, now.high)}</small></dd></div>
          <div><dt>Score to expect {when}</dt><dd>{Math.round(day.score)} of {EXAM_LEN}<small>{EXAM_PASS} is a pass</small></dd></div>
        </dl>
      </div>
      {n < EARLY && <p className="under">This is an early guess from {count(n, 'answer')}, so the band is wide. It means more after about {EARLY}.</p>}
      {when === 'in a week' && <p className="under">{past ? 'Your test date has passed, so this looks a week ahead. You can set a new one' : 'There is no test date yet, so this looks a week ahead. You can set the date'} in Settings on the home page.</p>}
      <p className="under">It is worked out from the 20 practice tests, and it can be too hopeful. The real test can ask other things too.</p>
      {until.length > 2 && <>
        <h3>How that chance has moved</h3>
        <p className="under">The line is your chance to pass {when}. The shaded area is the likely range.</p>
        <PassLine line={until} now={at} when={when} />
        <Numbers head={['After', 'Chance', 'Likely']} rows={thin(until).map((p) => [count(p.n, 'answer'), pct(p.pass), between(p.low, p.high)])} />
      </>}
    </section>
  )
}
/** At most twelve rows, always with the last. */
const thin = <T,>(xs: T[]): T[] => { const step = Math.ceil(xs.length / 12); return xs.filter((_, i) => (xs.length - 1 - i) % step === 0).reverse() }

/* ---------- 2. What should I do next? ---------- */

const STEP: Record<NextStep['kind'], (n: number) => string> = {
  /* One rule of the seven-day plan can cover several facts, so a single miss can count for more than one. */
  fix: (n) => (n === 1 ? 'Fix one thing you may have missed' : `Fix ${n} things you may have missed`),
  refresh: (n) => (n === 1 ? 'Refresh one thing before it fades' : `Refresh ${n} things before they fade`),
  new: (n) => (n === 1 ? 'Learn the last new thing' : `Learn something new, ${n} to go`),
}
const Next = ({ steps, topic, onDrive }: { steps: NextStep[]; topic: (t: number) => string; onDrive: () => void }) => {
  const worth = steps.filter((s) => s.open >= 0.1)
  return (
    <section>
      <h2>What helps most now</h2>
      {worth.length ? <ol className="next">{worth.map((s) => <li key={s.kind}><h3>{STEP[s.kind](s.count)}</h3><p>Worth up to {points(s.open)}. The biggest part is in {lower(topic(s.topic))}.</p></li>)}</ol>
        : <p>There is very little left to gain. A short drive a day keeps it fresh.</p>}
      <div className="actions"><button type="button" className="go big" onClick={onDrive}>Drive with your instructor</button></div>
      {worth.length > 1 && <p className="under">Your instructor mixes these for you, so you do not have to choose.</p>}
    </section>
  )
}

/* ---------- 3. Topics ---------- */

const TopicList = ({ rows, name, id }: { rows: ReturnType<typeof topicRows>; name: (t: number) => string; id: (t: number) => string }) => {
  const [all, setAll] = useState(false)
  const most = Math.max(0.5, rows[0].open)
  return <>
    <ul className="gains">{(all ? rows : rows.slice(0, 6)).map((r) => <li key={r.topic}><a href={`#/topics/${id(r.topic)}`}><span>{name(r.topic)}<small>{r.seen} of {r.of} seen</small></span><Bar share={r.open / most} /><strong>{r.open.toFixed(1)}<span className="hidden"> points</span></strong></a></li>)}</ul>
    <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show the top 6' : `Show all ${rows.length} topics`}</button>
  </>
}

/* ---------- 4. The practice tests ---------- */

const Tests = ({ exam: { tests } }: { exam: Exam }) => {
  const passes = passesToExpect(tests)
  const order = tests.map((t, i) => ({ ...t, n: i + 1 })).sort((a, b) => b.score - a.score), best = order[0], worst = order[order.length - 1]
  return (
    <section>
      <h2>The {tests.length} practice tests</h2>
      <p>The score to expect on each of them. {passes ? `A real try can land a few points higher or lower, so right now you would pass about ${passes} of the ${tests.length}.` : 'Right now none of them is likely to be a pass.'} The best is test {best.n}, the hardest is test {worst.n}.</p>
      <TestColumns tests={tests} />
      <Numbers head={['Test', 'Score to expect', 'Chance to pass it']} rows={tests.map((t, i) => [`Test ${i + 1}`, `${t.score.toFixed(1)} of ${EXAM_LEN}`, pct(t.pass)])} />
    </section>
  )
}

/* ---------- 5. How you learn ---------- */

const share = (x: number) => `${Math.round(Math.abs(x) * 100)}%`
/** Time per question next to the time expected for questions this long. No difference while that is still possible. */
const Pace = ({ t }: { t: Trait }) => {
  const range = `Likely ${t.low.toFixed(1)} to ${t.high.toFixed(1)} times`
  return t.low < 1 && t.high > 1 ? <dd>As expected<small>{range} the expected time.</small></dd> : <dd>{share(t.value - 1)} {t.value > 1 ? 'more' : 'less'}<small>than expected for questions this long. {range}.</small></dd>
}
const hundred = (x: number) => Math.round(Math.abs(x) * 100)

const Told = ({ f }: { f: Finding }) => {
  const t = HABIT_TEXT[f.group], up = f.diff > 0, tip = (up ? t.better : t.worse)[f.bucket]
  const [a, b] = [hundred(f.low), hundred(f.high)].sort((x, y) => x - y)
  return (
    <li>
      <h4>You do {up ? 'better' : 'worse'} {t.when[f.bucket]}</h4>
      <p>About {hundred(f.diff)} {up ? 'more' : 'fewer'} right answers in 100 than otherwise, when the questions are equally hard. Likely {a} to {b}, from {count(f.n, 'answer')}.</p>
      {tip && <p><strong>{tip}</strong></p>}
    </li>
  )
}
const Learning = ({ traits: { pace, keep, stick, usual }, report, mind }: { traits: ReturnType<typeof traits>; report: HabitReport; mind: Mind }) => {
  const names = (gs: HabitReport['early']) => and(gs.map((g) => lower(HABIT_TEXT[g].name)))
  const rows = GROUPS.flatMap((g) => mind.habits[g].map((t, i) => ({ g, i, t })))
  return (
    <section>
      <h2>How you learn</h2>
      <dl className="traits">
        <div><dt>Time per question</dt>{pace.known ? <Pace t={pace} /> : <dd>Still learning<small>It needs about 10 timed answers.</small></dd>}</div>
        <div><dt>How long you remember</dt>{keep.known ? <dd>{LASTS_TEXT[keep.lasts][0]}<small>{LASTS_TEXT[keep.lasts][1]}</small></dd> : <dd>Still learning<small>It needs more questions that come back after a break of a few hours or days.</small></dd>}</div>
        <div><dt>One explanation sticks</dt>{stick.known ? <dd>{pct(stick.value)}<small>of the time. Likely {between(stick.low, stick.high)}. Expected: about {pct(usual)}.</small></dd> : <dd>Still learning<small>It needs more questions that you missed and then met again.</small></dd>}</div>
      </dl>
      <h3>Your habits</h3>
      {report.found.length > 0 && <><ul className="findings">{report.found.map((f) => <Told key={f.group} f={f} />)}</ul><p className="under">This shows what goes together. It does not prove that one causes the other.</p></>}
      {report.same.length > 0 && <p className="under">No clear difference so far: {names(report.same)}.</p>}
      {report.early.length > 0 && <p className="under">Too early to say: {names(report.early)}. Each needs at least {ENOUGH} answers of two kinds.</p>}
      <Numbers head={['Situation', 'Answers', 'Right', 'Expected']} rows={rows.filter((r) => r.t.n).map(({ g, i, t }) => [HABIT_TEXT[g].label[i], t.n, `${Math.round((t.ok / t.n) * 100)}%`, `${Math.round((t.p / t.n) * 100)}%`])} label="See the numbers behind this" />
    </section>
  )
}

/* ---------- 6 to 9. Under the hood ---------- */

const Hood = ({ title, line, open: controlled, onOpenChange, children }: { title: string; line: string; open?: boolean; onOpenChange?: (v: boolean) => void; children: () => ReactNode }) => {
  const [localOpen, setLocalOpen] = useState(false)
  const open = controlled ?? localOpen
  const setOpen = (v: boolean) => { if (onOpenChange) onOpenChange(v); else setLocalOpen(v) }
  return <details className="panel" onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open) }}><summary><h3>{title}<small>{line}</small></h3></summary>{open && <div>{children()}</div>}</details>
}

const Plans = ({ plans: s, open, onOpenChange }: { plans?: Strategies; open: boolean; onOpenChange: (v: boolean) => void }) => {
  const line = s ? (s.pick ? `Favorite right now: ${lower(MOVE_TEXT[s.pick].name)}` : 'Nothing to choose from right now') : 'Eight ways to pick your next question'
  return (
    <Hood title="Which strategies work for you" line={line} open={open} onOpenChange={onOpenChange}>{() => {
      if (!s) return null
      const top = Math.max(0.01, ...s.rows.map((r) => r.value)), used = s.rows.reduce((a, r) => a + r.used, 0)
      const most = Math.max(0.2, ...s.rows.map((r) => Math.max(Math.abs(r.effect.low), Math.abs(r.effect.high))))
      const clear = (up: boolean) => s.rows.filter((r) => r.sure && r.effect.diff > 0 === up).map((r) => lower(MOVE_TEXT[r.move].name)), good = clear(true), bad = clear(false)
      return <>
        <p>Before each question your instructor chooses one of eight strategies. A neural network trained by deep Q-learning gives each one a value: what it expects you to gain over the next 20 questions or so. A value of 30 is one point on the exam. Later answers show what really stuck.</p>
        <ul className="plans">{s.rows.map((r) => (
          <li key={r.move} className={r.move === s.pick ? 'pick' : ''}>
            <h4>{MOVE_TEXT[r.move].name}{r.move === s.pick && <span>Favorite now</span>}</h4>
            <p>{MOVE_TEXT[r.move].does}</p>
            <dl>
              <div><dt>Value now</dt><dd>{r.open ? <><Bar share={r.value / top} />{two(r.value)}</> : 'Nothing to use it on'}</dd></div>
              <div><dt>Used</dt><dd>{count(r.used, 'time')}</dd></div>
              <div className="later"><dt>Remembered later</dt><dd>{r.effect.n ? <><RangeTrack value={r.effect.diff} low={r.effect.low} high={r.effect.high} most={most} sure={r.sure} /><span>{hundred(r.effect.diff) === 0 ? 'As expected' : `${hundred(r.effect.diff)} in 100 ${r.effect.diff > 0 ? 'more' : 'less'} than expected`}, likely {signed(r.effect.low)} to {signed(r.effect.high)}, from {count(r.effect.n, 'check')}</span></> : 'Not checked yet'}</dd></div>
            </dl>
          </li>
        ))}</ul>
        <p className="under">{good.length > 0 && `Clearly better for you than expected: ${and(good)}. `}{bad.length > 0 && `Clearly worse for you than expected: ${and(bad)}. `}{!good.length && !bad.length && 'So far no strategy is clearly better or worse for you than expected.'} {used > 0 && 'A few choices are made on purpose just to try something else.'}</p>
      </>
    }}</Hood>
  )
}
const signed = (x: number) => (hundred(x) === 0 ? '0' : `${x < 0 ? 'minus' : 'plus'} ${hundred(x)}`)

const Models = ({ mind }: { mind: Mind }) => {
  const m = modelReport(mind.brain), said = saidAndCame(mind.brain), miss = said.filter((r) => !r.fits).sort((a, b) => Math.abs(b.came - b.said) - Math.abs(a.came - a.said))[0]
  const off = (x: number) => (Math.abs(x) < 0.005 ? 'the same error as a plain guess' : `${share(x)} ${x > 0 ? 'less' : 'more'} error than a plain guess`)
  return (
    <Hood title="How well it knows you" line={m.n < EARLY ? `Needs ${EARLY} answers first` : off(m.joint).replace(/^./, (c) => c.toUpperCase())}>{() => <>
      <p>Four models each predict whether you will be right, before you answer. The better a model reads you, the more say it gets. A plain guess always says your average so far.</p>
      <ul className="models">{m.rows.map((r) => (
        <li key={r.model}><h4>{EXPERT_TEXT[r.model].name}<small>{EXPERT_TEXT[r.model].known}</small></h4><p>{EXPERT_TEXT[r.model].does}</p><div><Bar share={r.share} /><strong>{Math.round(r.share * 100)}% of the say</strong></div><p className="under">{m.n < EARLY ? 'Too early to judge.' : `${off(r.better).replace(/^./, (c) => c.toUpperCase())}.`}</p></li>
      ))}</ul>
      <h4>When it says 80%, are you right 80% of the time?</h4>
      {said.length ? <>
        <p>{!miss ? 'Yes, as far as the numbers can tell.' : `Not quite. When it says ${pct(miss.said)}, you are right ${pct(miss.came)} of the time, so ${miss.came < miss.said ? 'it is a little too sure of you' : 'you do better than it thinks'}.`} The dot is how often you were right, the bar its likely range, and the dashed line what the models said.</p>
        <ul className="said">{said.map((r) => <li key={r.said}><span>Said {pct(r.said)}</span><SaidTrack {...r} /><span>Right {pct(r.came)}<small>{count(r.n, 'answer')}</small></span></li>)}</ul>
      </> : <p className="under">This needs a few more answers.</p>}
    </>}</Hood>
  )
}

const Networks = ({ plans: s, open, onOpenChange, memory }: { plans?: Strategies; open: boolean; onOpenChange: (v: boolean) => void; /** The numbers the recurrent network keeps. */ memory: Float32Array }) => {
  const tried = tryout()
  return (
    <Hood title="The networks at work" line="Two small neural networks, live" open={open} onOpenChange={onOpenChange}>{() => {
      if (!s) return null
      const [inputs, first, second] = s.layers
      return <>
        <h4>The one that reads your answers</h4>
        <p>It keeps {memory.length} numbers about you and changes them after every answer. It worked out by itself what each number means, so they have no names. Up is above zero, down is below.</p>
        <Equalizer values={memory} />
        <Numbers head={['Number', 'Now']} rows={[...memory].map((v, i) => [i + 1, two(v)])} />
        <h4>The one that chooses a strategy</h4>
        <p>It looks at {inputs.length} facts about this moment and passes them through two layers. A stronger color means more active. Orange is below zero.</p>
        <Layer name="What it looks at" values={inputs} /><Layer name="First layer" values={first} /><Layer name="Second layer" values={second} />
        <ul className="outputs" aria-label="Value of each strategy">{s.rows.map((r) => <li key={r.move} className={r.move === s.pick ? 'pick' : r.open ? '' : 'shut'}><span>{MOVE_TEXT[r.move].name}</span><strong>{two(r.value)}</strong></li>)}</ul>
        <p className="under">The highest value wins, unless there is nothing to use it on (those are crossed out). Results from your own later answers can tip the balance.</p>
        {tried && <p className="under">Tested before release on {tried.learners.toLocaleString('en-US')} made-up learners, all with the same study time. With your instructor they got {tried.mine.toFixed(1)} of 36 right on test day. With the 20 tests in order they got {tried.tests.toFixed(1)}.</p>}
      </>
    }}</Hood>
  )
}

const Signals = ({ recent, bank, now }: { recent: Signal[]; bank: Loaded; now: number }) => {
  const [many, setMany] = useState(8)
  const ask = (s: Signal) => bank.question.get(s.q)?.q.q ?? QUESTION.get(s.q)?.q ?? s.about
  return (
    <Hood title="What it notices, answer by answer" line={recent.length ? `The last ${count(recent.length, 'answer')}` : 'Nothing yet'}>{() => <>
      <p>{recent.length ? 'Open one to see everything that is stored for it.' : 'The next answers you give will show up here.'}</p>
      <ul className="heard">{recent.slice(0, many).map((s) => (
        <li key={`${s.visit}${s.seq}`}><details><summary><span><b className={s.ok ? 'ok' : 'miss'}>{s.ok ? 'Right' : 'Wrong'}</b> {ask(s)}<small>{[ago(now - Date.parse(s.at)), ...noticed(s)].join(', ')}</small></span></summary>
          {everything(s).map((g) => <div key={g.title}><h4>{g.title}</h4><dl>{g.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>)}
        </details></li>
      ))}</ul>
      {recent.length > many && <button type="button" className="quiet" onClick={() => setMany(many + 20)}>Show more</button>}
    </>}</Hood>
  )
}

/* ---------- 10. Your data ---------- */

const YourData = ({ n, paused, onPause, onErase, onBeforeDownload }: { n: number; paused: boolean; onPause: (p: boolean) => void; onErase: () => Promise<void>; onBeforeDownload?: () => Promise<unknown> }) => {
  const [step, setStep] = useState<'' | 'ask' | 'busy' | 'done'>('')
  const [error, setError] = useState('')
  const [pauseNote, setPauseNote] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const erase = async () => { setStep('busy'); setError(''); try { await onErase(); setStep('done') } catch (e) { setError((e as Error).message); setStep('ask') } }
  const togglePause = () => {
    const next = !paused
    onPause(next)
    setPauseNote(next ? 'Measuring is paused. Only what you answer and when is saved.' : 'Measuring is on again.')
  }
  const download = async (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    if (downloading) return
    setDownloading(true); setDownloadError('')
    try {
      await onBeforeDownload?.()
      const who = currentSpeaker()
      const res = await fetch('/api/signals', { cache: 'no-store', headers: who ? { 'x-user': who } : {} })
      if (!res.ok || !res.headers.get('content-type')?.includes('text/csv')) {
        const body = await res.json().catch(() => null) as { error?: string } | null
        throw new Error(body?.error || 'Could not download your data right now. Try again in a minute.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement('a'), { href: url, download: 'permit-signals.csv' })
      document.body.append(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch (err) {
      setDownloadError(err instanceof Error && err.message && err.name !== 'TypeError' ? err.message : 'You seem to be offline. Reconnect and try downloading again.')
    } finally { setDownloading(false) }
  }
  return (
    <section className="your-data">
      <h2>Your data</h2>
      <p><strong>Measured, only inside this app:</strong> what you answer and when, how long it takes, where you tap or point on a question, changes of mind, pauses, scrolling, how long the explanation is open, whether the app is in view, and the kind of screen you use. Each browser gets a random number, to keep its answers in order.</p>
      <p><strong>Never measured:</strong> camera, microphone, exact location, other apps and what you do on other websites.</p>
      <p>It is saved in your account, and only used to choose your questions and to fill this page. While measuring is paused, only what you answer and when is saved. Your activity log goes on.</p>
      <p><strong>Page views:</strong> Vercel, which hosts this app, stores which page is opened and when, the website or page you came from, roughly where you are, such as the city, and your kind of browser and device. It gets no name and no answers with that. Pausing stops this too, except on the login page. Your other devices stop once they notice the pause. Page views cannot be downloaded or erased here.</p>
      <div className="actions">
        <button type="button" className="quiet" aria-pressed={paused} onClick={togglePause}>{paused ? 'Start measuring again' : 'Pause measuring'}</button>
        {n > 0 && <a className="quiet" href="/api/signals" download aria-busy={downloading} onClick={download}>{downloading ? 'Preparing spreadsheet' : 'Download it as a spreadsheet'}</a>}
        {n > 0 && step !== 'ask' && step !== 'busy' && <button type="button" className="quiet" onClick={() => setStep('ask')}>Erase it</button>}
      </div>
      {pauseNote && <p role="status">{pauseNote}</p>}
      {downloadError && <p className="alert" role="alert">{downloadError}</p>}
      {(step === 'ask' || step === 'busy') && (
        <div className="sure" role="group" aria-label="Erase what your instructor learned">
          <p>This erases what your instructor measured and learned about you, on all your devices. Your scores, topics and activity log stay. You cannot undo it.</p>
          <div className="actions"><button type="button" className="danger" disabled={step === 'busy'} onClick={erase}>{step === 'busy' ? 'Erasing' : 'Yes, erase it'}</button><button type="button" className="quiet" disabled={step === 'busy'} autoFocus onClick={() => { setStep(''); setError('') }}>Keep it</button></div>
          {error && <p className="alert" role="alert">{error}</p>}
        </div>
      )}
      {step === 'done' && <p role="status">Erased. Your instructor starts from zero.</p>}
    </section>
  )
}

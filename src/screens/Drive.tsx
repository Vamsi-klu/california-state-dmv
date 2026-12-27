import { useEffect, useRef, useState } from 'react'
import type { Step } from '../brain/brain'
import { EXPERTS } from '../brain/brain'
import { MOVES } from '../brain/coach'
import type { Mind } from '../brain/mind'
import type { Question, Visual } from '../data'
import { useTrack } from '../lib/account'
import type { Loaded } from '../lib/bank'
import { DAYS, newSeed } from '../lib/engine'
import type { StopId, State } from '../lib/engine'
import { testWhen } from '../lib/instructor'
import type { Core, Forecast, Instructor, Pick } from '../lib/instructor'
import type { How } from '../lib/signals'
import { buzz, play } from '../lib/sound'
import { Back, SeeLink, StepBack, useArrows } from '../ui/bits'
import { VisualView } from '../ui/VisualView'
import { Feedback } from '../ui/Feedback'
import { useFresh, useReadFirst } from '../ui/fresh'
import { sentences } from '../lib/points'
import { Explain, Points } from '../ui/Points'
import { Postcard, SideCar } from '../ui/Postcard'
import { QuestionCard } from '../ui/QuestionCard'
import { TeachCard } from '../ui/TeachCard'
import { EARLY, ago, between, count, pct, time, two } from '../lib/say'
import { EXPERT_TEXT, MOVE_TEXT } from '../ui/charts/words'
import './drive.css'

/** Questions between two rest stops. */
const LEG = 10
/** Whether the next press after this answer opens a rest stop (full leg or fatigue break). */
export const shouldRest = (legLength: number, tired: boolean): boolean => legLength >= LEG || (tired && legLength >= 5)

/** Why the instructor chose this question, with the numbers it used. */
export const why = (p: Pick, mind: Mind, bank: Loaded, now = Date.now()): string => {
  const i = p.d.unit, t = mind.brain.traces[i], u = mind.course.units[i]
  const times = Math.round(u.weight * 20)
  switch (p.move) {
    case 'repair': return `You missed this ${t ? ago(now - (t.missed ?? t.at)) : 'before'}.`
    case 'refresh': return `You had this right${t ? `, and last saw it ${ago(now - t.at)}` : ''}. The chance that you still know it is about ${pct(mind.brain.know(i, now))}.`
    case 'fresh': return !p.fact ? 'New to you. The 20 practice tests skip it, but the handbook has it.' : `New to you. The 20 tests ask about it ${times === 1 ? 'once' : `${times} times`}.`
    case 'teach': return 'New, and hard to guess. Read it first, then try it.'
    case 'weak': {
      const topic = bank.topics[u.topic]?.name ?? 'This topic', tried = mind.course.units.some((x, j) => x.topic === u.topic && mind.brain.traces[j])
      return tried ? `${topic} is your weakest topic right now.` : `${topic} is new to you, and it looks like your hardest topic.`
    }
    case 'alike': return 'People mix this up with something you just saw.'
    case 'easy': return 'One you know well, to keep you rolling.'
    case 'mixed': return 'Picked at random, like on the real test.'
  }
}

/** The picture that belongs to a fact, if it has one. */
const pictureOf = (qs: Question[]): Visual | undefined => { for (const q of qs) { const v = q.kind === 'pick' ? q.options[0] : q.visual; if (v) return v } return undefined }

export interface DriveProps {
  ins: Instructor & { core: Core; forecast?: Forecast }
  bank?: Loaded
  error?: string
  onRetry: () => void
  state: State
  /** Logs the answer everywhere it counts. Returns what the instructor made of it. */
  onAnswer: (pick: Pick, ok: boolean, given: string, ms: number, how: How) => Step | undefined
  onMet: () => void
  onStarted: () => void
  onLeave: (score: { right: number; total: number }) => void
  onDashboard: () => void
}

export const Drive = ({ ins, bank, error, onRetry, state, onAnswer, onMet, onStarted, onLeave, onDashboard }: DriveProps) => {
  const { core, mind } = ins
  const [pick, setPick] = useState<Pick>()
  const [reason, setReason] = useState('')
  const [read, setRead] = useState(false)
  const [seenQ, setSeenQ] = useState(false)
  const [result, setResult] = useState<boolean>()
  const [given, setGiven] = useState('')
  const [step, setStep] = useState<Step>()
  const [measured, setMeasured] = useState<Measured>()
  /** Chance that this is still known on test day, as it stood before the answer. */
  const [held, setHeld] = useState(0)
  const [leg, setLeg] = useState<boolean[]>([])
  const [score, setScore] = useState({ right: 0, total: 0 })
  const [run, setRun] = useState(0)
  const [rest, setRest] = useState<Rest>()
  const [asked, setAsked] = useState(0)
  /** The answers of question number `asked` are mixed with this added, so no two drives put them in the same places. */
  const [mix] = useState(newSeed)
  const [inside, setInside] = useState(false)
  const track = useTrack()
  const paused = state.signals === 'off'
  /** The chance to pass that the last rest stop of this drive showed. */
  const said = useRef<number>(undefined)
  const begun = useRef(false)
  const ready = !!mind && !!bank

  const ask = () => {
    const p = core.next(state)
    setPick(p ?? undefined); setReason(p && mind && bank ? why(p, mind, bank) : ''); setRead(!p?.taught); setSeenQ(!p?.taught); setResult(undefined); setStep(undefined); setMeasured(undefined); setAsked((n) => n + 1)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (!ready || !state.met || pick || rest) return
    if (!begun.current) { begun.current = true; onStarted() }
    ask()
  }, [ready, state.met, pick, rest]) // eslint-disable-line
  useEffect(() => () => core.stopped(), [core])

  const leave = () => onLeave(score)
  if (!state.met) return <Meet onGo={onMet} onBack={leave} />
  if (error && !bank || ins.error) return <Wait onBack={leave}><h1>Your instructor is late</h1><p>{ins.error ?? error}</p><button type="button" className="go" onClick={onRetry}>Try again</button></Wait>
  if (!ready) return <Wait onBack={leave}><h1 role="status">Your instructor is getting in the car</h1><p>It is reading what you answered so far.</p></Wait>
  if (rest) return <RestStop rest={rest} state={state} onGo={() => { setRest(undefined); setLeg([]) }} onLeave={leave} onDashboard={onDashboard} />
  if (!pick) return <Wait onBack={leave}><h1>Nothing to ask right now</h1><p>Take a break. Come back in a few minutes.</p></Wait>

  const { q, fact } = pick, n = mind.brain.n, when = testWhen(state)
  const forecast = n >= EARLY ? ins.forecast : undefined
  const answer = (ok: boolean, given: string, ms: number, how: How) => {
    play(ok ? 'right' : 'wrong', run); buzz(ok)
    setHeld(mind.brain.know(pick.d.unit, ins.test))
    setResult(ok); setGiven(given); setRun(ok ? run + 1 : 0); setLeg([...leg, ok]); setScore({ right: score.right + (ok ? 1 : 0), total: score.total + 1 })
    setStep(onAnswer(pick, ok, given, ms, how)); setMeasured(paused ? undefined : { ms, how })
  }
  const willRest = shouldRest(leg.length, mind.brain.tired)
  const next = () => {
    core.moveOn()
    if (willRest) {
      setRest({ right: leg.filter(Boolean).length, total: leg.length, before: said.current, now: core.forecast, n: mind.brain.n, tired: mind.brain.tired, day: DAYS[Math.floor(score.total / LEG) % DAYS.length].day })
      said.current = core.forecast?.pass
      setPick(undefined); play('rest'); window.scrollTo(0, 0)
    } else ask()
  }
  const place = Math.min(leg.length, LEG)
  return (
    <main className="quiz drive">
      <header className="strip">
        <Postcard day={DAYS[Math.floor(score.total / LEG) % DAYS.length].day} />
        <div className="strip-top"><Back onClick={leave}>Stop</Back><span className="odds" aria-live="polite">{n >= EARLY && forecast ? <><b>{pct(forecast.pass)}</b> to pass {when}</> : <>Getting to know you, {Math.min(n, EARLY)} of {EARLY}</>}</span></div>
        <div className="track" role="progressbar" aria-label="Questions until the next rest stop" aria-valuemin={0} aria-valuemax={LEG} aria-valuenow={place}>
          {leg.map((ok, i) => <i key={i} className={ok ? 'ok' : 'cone'} style={{ left: `${((i + 0.5) / LEG) * 100}%` }} />)}
          <div className="mover" style={{ transform: `translateX(${(place / LEG) * 100}%)` }}><SideCar /></div>
        </div>
      </header>
      <p id="why-tab" className="why-tab"><b>{MOVE_TEXT[pick.move].name}</b> <span>{pick.taught && read ? 'Now see if it stuck.' : reason}</span></p>
      {!read
        ? fact
          ? <Show key={asked} picture={pictureOf(fact.questions)} title={bank.topics.find((t) => t.id === fact.topic)?.name ?? ''} say={fact.say} note={fact.note} see={fact.see} button={seenQ ? 'Back to the question' : 'Got it, test me'} onNext={() => { setRead(true); setSeenQ(true); window.scrollTo(0, 0) }} />
          : <TeachCard key={asked} id={q.concept} button={seenQ ? 'Back to the question' : 'Got it, test me'} onNext={() => { setRead(true); setSeenQ(true); window.scrollTo(0, 0) }} />
        : <>
          <QuestionCard key={asked} q={q} result={result} seed={mix + asked} paused={paused} describedBy="why-tab" onAnswer={answer} />
          {result === undefined && pick.taught && <div className="step-row"><StepBack onClick={() => { if (!fact) track('rule_opened', { rule: q.concept }); setRead(false); window.scrollTo(0, 0) }}>Back to the rule</StepBack></div>}
          {result !== undefined && (
            <Feedback q={q} ok={result} given={given} run={run} fact={fact} next={willRest ? 'Rest stop' : 'Next'} onNext={next}>
              {step && <Shift when={when} before={held} now={mind.brain.know(pick.d.unit, ins.test)} ok={result} onGuess={pick.taught ? undefined : () => { const more = core.guessed(); if (more) setStep({ ...more }); return !!more }} />}
            </Feedback>
          )}
          {result !== undefined && step && (paused || measured) && <Inside open={inside} onToggle={setInside} step={step} measured={paused ? undefined : measured} paused={paused} pick={pick} mind={mind} />}
        </>}
    </main>
  )
}

/* ---------- Pieces ---------- */

const Wait = ({ children, onBack }: { children: React.ReactNode; onBack: () => void }) => <main className="page drive-wait"><Back onClick={onBack} />{children}</main>

const Meet = ({ onGo, onBack }: { onGo: () => void; onBack: () => void }) => (
  <main className="page drive-wait">
    <Back onClick={onBack} />
    <h1>Meet your instructor</h1>
    <ul className="meet">
      <li><b>It picks every question.</b> New ones, ones you missed, and ones you are about to forget, planned for your test day.</li>
      <li><b>It notices how you answer.</b> How long you take, changes of mind, and how long you read the explanation.</li>
      <li><b>It learns with every answer.</b> It works out what you know and what helps you most, right away.</li>
      <li><b>It only sees this app.</b> No camera, microphone or location. You can pause it or erase what it learned at any time.</li>
    </ul>
    <button type="button" className="go big" onClick={onGo}>Start driving</button>
  </main>
)

const moves = (v?: Visual) => v?.t === 'scene' && ['cross', 'round', 'hill'].includes(v.scene.k)

/** One thing the 20 tests ask about, before the question on it. The first sentence says what it is, and the rest are bullet points. */
const Show = ({ picture, title, say, note, see, button = 'Got it, test me', onNext }: { picture?: Visual; title: string; say: string; note?: string; see?: [string, string]; button?: string; onNext: () => void }) => {
  const [first, ...rest] = sentences(say)
  const [again, setAgain] = useState(0)
  const heading = useReadFirst()
  const fresh = useFresh()
  useArrows(undefined, onNext)
  return (
    <section className="teach">
      {picture && (
        <div className="visual">
          <VisualView v={picture} demo playKey={again} />
          {moves(picture) && <button type="button" className="quiet" onClick={() => setAgain((n) => n + 1)}>Play it again</button>}
        </div>
      )}
      <div className="teach-text">
        <p className="small">{title}</p>
        <h1 id="rule-text" ref={heading} tabIndex={-1}>{first}</h1>
        {rest.length > 0 && <div id="rule-more"><Points of={rest} /></div>}
        {note && <Explain text={note} />}
        <div className={`actions ${fresh}`}><button type="button" className="go" onClick={onNext}>{button}</button></div>
        {see && <p><SeeLink see={see} /></p>}
      </div>
    </section>
  )
}

/** What this one answer changed, looking ahead to test day. */
interface ShiftProps {
  when: string
  before: number
  now: number
  ok: boolean
  /** Missing when the rule was shown right before. Says no when the answer is gone, because everything was erased on another device. */
  onGuess?: () => boolean
}
export const Shift = ({ when, before, now, ok, onGuess }: ShiftProps) => {
  const [told, setTold] = useState(false)
  return (
    <p className="shift">
      <span>{told && 'Noted, it will come back sooner. '}Chance that you know this {when}: {pct(before) === pct(now) ? <>still <b>{pct(now)}</b>.</> : <><b>{pct(before)}</b> before, <b>{pct(now)}</b> now.</>}</span>
      {ok && !told && onGuess && <button type="button" className="quiet" onClick={() => { if (onGuess()) setTold(true) }}>I guessed</button>}
    </p>
  )
}

export interface Measured { ms: number; how: How }
/** What was noticed and what the models made of it, for anyone who wants to look. */
export const Inside = ({ open, onToggle, step, measured, paused, pick, mind }: { open: boolean; onToggle: (v: boolean) => void; step: Step; measured?: Measured; paused?: boolean; pick: Pick; mind: Mind }) => {
  const { values, offers, trial } = pick.d
  const can = MOVES.map((m, i) => ({ m, i })).filter(({ i }) => offers[i])
  const low = Math.min(...can.map(({ i }) => values[i])), high = Math.max(...can.map(({ i }) => values[i]))
  const bar = (x: number) => <i><b style={{ width: `${x * 100}%` }} /></i>
  const speed = step.z === undefined ? '' : step.z < -0.5 ? ', faster than your usual' : step.z > 0.5 ? ', slower than your usual' : ', your usual speed'
  return (
    <details className="inside" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>What your instructor noticed</summary>
      <div>
        {!paused && measured ? (
          <section>
            <h2>This answer</h2>
            <dl>
              <div><dt>Time to answer</dt><dd>{time(measured.ms)}{speed}</dd></div>
              <div><dt>First move after</dt><dd>{time(measured.how.first)}</dd></div>
              <div><dt>Changes of mind</dt><dd>{measured.how.switches}</dd></div>
              {measured.how.away > 0 && <div><dt>Away from the app</dt><dd>{time(measured.how.away)}</dd></div>}
            </dl>
          </section>
        ) : paused && (
          <section>
            <h2>This answer</h2>
            <p>Measuring is paused, so timing and changes of mind were not recorded.</p>
          </section>
        )}
        <section>
          <h2>What the models expected</h2>
          <p>{pick.taught ? 'You had just read it, so a right answer was likely. Without that, this was the chance.' : 'The chance of a right answer, before you gave it.'}</p>
          <ul className="bars">
            {EXPERTS.map((e, k) => <li key={e}><span>{EXPERT_TEXT[e].name}<small>{pct(mind.brain.share[k])} of the vote</small></span>{bar(step.said[e])}<strong>{pct(step.said[e])}</strong></li>)}
            <li className="sum"><span>{pick.taught ? 'After reading it' : 'Together'}</span>{bar(step.p)}<strong>{pct(step.p)}</strong></li>
          </ul>
        </section>
        <section>
          <h2>Why this strategy</h2>
          <p>{trial ? 'This one was a deliberate try of something else, to learn what works for you.'
            : `The Q-network rates each strategy by what it should bring you over the next questions. Higher is better.${values[pick.d.move] < high ? ' Your own results so far, plus a little chance, tipped it toward this one. The chance is how it finds out what works for you.' : ''}`}</p>
          <ul className="bars">
            {can.sort((a, b) => values[b.i] - values[a.i]).map(({ m, i }) => <li key={m} className={i === pick.d.move ? 'chosen' : ''}><span>{MOVE_TEXT[m].name}</span>{bar(high > low ? 0.08 + 0.92 * ((values[i] - low) / (high - low)) : 1)}<strong>{two(values[i])}</strong></li>)}
          </ul>
        </section>
      </div>
    </details>
  )
}

/** The chance to pass, in words. Before 20 answers it is an early guess, as on the dashboard. `before` is what the last stop said, if this drive had one. */
export const Outlook = ({ now, before = now.pass, n, when }: { now: Forecast; before?: number; n: number; when: string }) => {
  const left = EARLY - n, change = Math.round(now.pass * 100) - Math.round(before * 100)
  if (left > 0) return <p>Early guess: <strong>{pct(now.pass)}</strong> to pass {when}. {count(left, 'more answer')} {left === 1 ? 'makes' : 'make'} it solid.</p>
  return <p>Your chance to pass {when} is about <strong>{pct(now.pass)}</strong>{change ? `, ${count(Math.abs(change), 'point')} ${change > 0 ? 'up' : 'down'} since the last stop` : ''}. Most likely {between(now.low, now.high)} if you stopped practicing now.</p>
}

interface Rest { right: number; total: number; before?: number; now?: Forecast; n: number; tired: boolean; day: StopId }
const RestStop = ({ rest: r, state, onGo, onLeave, onDashboard }: { rest: Rest; state: State; onGo: () => void; onLeave: () => void; onDashboard: () => void }) => {
  const fresh = useFresh()
  const heading = useReadFirst()
  return (
    <main className="rest">
      <Postcard day={r.day} />
      <div className="rest-text">
        <h1 ref={heading} tabIndex={-1}>{r.tired ? 'Time for a real break' : `${r.right} of ${r.total} right`}</h1>
        {r.tired && <p>Your answers are getting slower or less sure than your own normal. Ten minutes away will do more than ten more questions.</p>}
        {r.now && <Outlook now={r.now} before={r.before} n={r.n} when={testWhen(state)} />}
        {state.reason && <p>You are doing this for: <strong>{state.reason}</strong></p>}
        <div className={`actions ${fresh}`}>
          <button type="button" className="go" onClick={r.tired ? onLeave : onGo}>{r.tired ? 'Take a break' : 'Keep driving'}</button>
          <button type="button" className="quiet" onClick={r.tired ? onGo : onLeave}>{r.tired ? 'Keep driving anyway' : 'Stop here'}</button>
          <button type="button" className="quiet" onClick={onDashboard}>See your progress</button>
        </div>
      </div>
    </main>
  )
}

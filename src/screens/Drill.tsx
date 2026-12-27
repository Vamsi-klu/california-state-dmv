import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Question } from '../data'
import { remembered, useTrack } from '../lib/account'
import { againDrill, drillScore, fixDrill, missedFacts, missedText, pictureOf, playable, standing, testNumber } from '../lib/bank'
import type { Drill as DrillState, Loaded } from '../lib/bank'
import { EXAM_PASS, answerText } from '../lib/engine'
import { DAYS } from '../lib/engine'
import type { State } from '../lib/engine'
import type { How } from '../lib/signals'
import { buzz, play } from '../lib/sound'
import { usePageView } from '../lib/views'
import { Back, Petals, SeeLink, StepBack } from '../ui/bits'
import { VisualView } from '../ui/VisualView'
import { Feedback } from '../ui/Feedback'
import { useFresh, useReadFirst } from '../ui/fresh'
import { Explain } from '../ui/Points'
import { Postcard, SideCar } from '../ui/Postcard'
import { QuestionCard } from '../ui/QuestionCard'
import { NoBank } from './Topics'
import './topics.css'

export interface DrillProps {
  bank?: Loaded
  error?: string
  onRetry: () => void
  state: State
  today: string
  /** Logs the answer and saves it in `state.drill`. */
  onAnswer: (q: Question, ok: boolean, given: string, ms: number, how: How) => void
  /** Clears `state.drill`, and keeps the result of a practice test. The screen holds on to what it shows. */
  onFinish: (score: { right: number; total: number }) => void
  onStart: (d: DrillState) => void
  /** Leaves with the place saved. */
  onLeave: () => void
  onTopics: () => void
}
/** A finished drill, with the bank version it came from and who played it. */
interface Kept { drill: DrillState; at: number; version: string; who?: string }
type Done = Kept & { /** Back after a reload, so without the fanfare. */ again?: boolean } & ReturnType<typeof drillScore>

/* The score page is kept for this tab, so a reload does not lose the list of misses. */
const KEPT = 'trip:score', HOUR = 3_600_000
const keep = (k: Kept | null) => { try { if (k) sessionStorage.setItem(KEPT, JSON.stringify(k)); else sessionStorage.removeItem(KEPT) } catch { /* storage is off: a reload goes to the topics */ } }
const kept = (bank: Loaded): Done | undefined => {
  try {
    const k = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Kept | null
    return k && k.version === bank.version && k.who === remembered()?.id && Date.now() - k.at <= HOUR && playable(bank, k.drill) ? { ...k, again: true, ...drillScore(bank, k.drill) } : undefined
  } catch { return undefined }
}

export const Drill = ({ bank, error, onRetry, state, onAnswer, onFinish, onStart, onLeave, onTopics }: DrillProps) => {
  const drill = state.drill
  const [done, setDone] = useState<Done | undefined>(() => (bank && !drill ? kept(bank) : undefined))
  const restored = useMemo(() => (bank && !done && !drill ? kept(bank) : undefined), [bank, done, drill])
  useEffect(() => { if (restored) setDone(restored) }, [restored])
  const activeDone = done ?? restored
  /* Nothing to show: the topics page tidies up a drill that no longer fits. */
  const open = activeDone?.drill ?? drill
  const lost = !!bank && (!open || !playable(bank, open))
  useEffect(() => { if (lost) onTopics() }, [lost]) // eslint-disable-line
  usePageView(!lost && !!bank && state.signals !== 'off' ? '/drill' : undefined)
  if (lost) return null
  if (!bank) return <NoBank error={error} onRetry={onRetry} onBack={onLeave} back="Topics" />
  if (activeDone) return <Score bank={bank} state={state} done={activeDone} onTopics={onTopics} onStart={(d) => { setDone(undefined); onStart(d); window.scrollTo(0, 0) }} />
  const finish = () => { const s = drillScore(bank, drill!); setDone({ drill: drill!, at: Date.now(), version: bank.version, who: remembered()?.id, ...s }); onFinish({ right: s.right, total: s.total }); window.scrollTo(0, 0) }
  return <Run key={`${drill!.key}:${drill!.items[0]}`} bank={bank} drill={drill!} onAnswer={onAnswer} onLeave={onLeave} onEnd={finish} />
}

/** Right answers in a row, up to and including question `i`. */
const streakAt = (marks: boolean[], i: number) => { let n = 0; while (i - n >= 0 && marks[i - n]) n++; return n }

/** The road at the top: one mark per answer, and the car where you are now. */
const Road = ({ bank, drill, run = 0, parked, children }: { bank: Loaded; drill: DrillState; run?: number; parked?: boolean; children: ReactNode }) => {
  const { items, marks } = drill
  const n = testNumber(drill.key)
  const place = (n ?? Math.max(0, bank.topics.findIndex((t) => t.id === bank.question.get(items[0])!.fact.topic))) % DAYS.length
  const here = (marks.length / items.length) * 100
  return (
    <header className={`strip ${parked ? 'parked-up' : ''}`}>
      <Postcard day={DAYS[place].day} />
      <div className="strip-top">{children}</div>
      <div className={`track ${items.length > 20 ? 'dense' : ''}`} {...(parked ? { 'aria-hidden': true } : { role: 'progressbar', 'aria-label': 'Questions answered', 'aria-valuemin': 0, 'aria-valuemax': items.length, 'aria-valuenow': marks.length })}>
        {items.length <= 60 && marks.map((ok, i) => <i key={i} className={ok ? 'ok' : 'cone'} style={{ left: `calc((100% - var(--spot, 0px)) * ${(i + 0.5) / items.length})` }} />)}
        <div className="mover" style={parked ? undefined : { transform: `translateX(${here}%)` }}><SideCar /></div>
        {run > 1 && <b key={run} className="combo" style={{ left: `clamp(56px, ${here}%, calc(100% - 62px))` }}>{run} in a row</b>}
      </div>
    </header>
  )
}

const Run = ({ bank, drill, onAnswer, onLeave, onEnd }: { bank: Loaded; drill: DrillState; onAnswer: DrillProps['onAnswer']; onLeave: () => void; onEnd: () => void }) => {
  const { items, marks } = drill
  const [at, setAt] = useState(marks.length)
  const over = at >= items.length
  /* Reloaded after the last answer, before the score. */
  useEffect(() => { if (over) onEnd() }, [over]) // eslint-disable-line
  if (over) return null
  const { q, fact } = bank.question.get(items[at])!
  const result: boolean | undefined = marks[at]
  const n = testNumber(drill.key)
  const again = !n && items.slice(0, at).some((id) => bank.question.get(id)!.fact === fact)
  const back = !n && items.slice(at + 1).some((id) => bank.question.get(id)!.fact === fact)
  const run = streakAt(marks, result === undefined ? at - 1 : at)
  const to = (n: number) => { setAt(n); window.scrollTo(0, 0) }
  const before = at > 0 ? () => to(at - 1) : undefined
  return (
    <main className="quiz drill">
      <Road bank={bank} drill={drill} run={run}><Back onClick={onLeave}>Leave</Back><span>{drill.name}, {at + 1} of {items.length}</span></Road>
      {again && result === undefined && <p id="second-try" className="second-try">Second try. You missed this one a moment ago.</p>}
      <QuestionCard key={`${at}-${q.id}`} q={q} result={result} describedBy={again && result === undefined ? 'second-try' : undefined} onAnswer={(ok, given, ms, how) => { play(ok ? 'right' : 'wrong', run); buzz(ok); onAnswer(q, ok, given, ms, how) }} />
      {result !== undefined && (
        <Feedback q={q} fact={fact} ok={result} given={drill.given[at]} run={run} next={at + 1 === items.length ? 'See your score' : 'Next'} onNext={() => to(at + 1)} onBack={before}
          note={result ? (again ? 'Fixed.' : undefined) : back ? 'This one comes back in a few questions.' : 'This one goes on your list to fix.'} />
      )}
      {result === undefined && before && <div className="step-row"><StepBack onClick={before} /></div>}
    </main>
  )
}

const Score = ({ bank, state, done, onStart, onTopics }: { bank: Loaded; state: State; done: Done; onStart: (d: DrillState) => void; onTopics: () => void }) => {
  const { drill, right, total, missed, at, version, who, again } = done
  const track = useTrack()
  const [copyState, setCopyState] = useState<'' | 'ok' | 'fail'>('')
  const tapSafe = useFresh()
  const heading = useReadFirst()
  /* A reload leaves it there. Going on to anything else clears it. */
  useEffect(() => { keep({ drill, at, version, who }); return () => keep(null) }, [drill, at, version, who])
  const n = testNumber(drill.key)
  const pass = n ? right >= EXAM_PASS : right === total
  const cheer = useRef(pass && !again)
  useEffect(() => { if (cheer.current) play('finish') }, [])
  /* Missed here and not fixed on the second try. */
  const still = [...new Set(missed.map((x) => x.fact))].filter((f) => standing(state, f.id) === 'missed')
  const left = Math.min(20, missedFacts(bank, state).length)
  const fresh = bank.topics.some((t) => t.id === drill.key) ? bank.facts.filter((f) => f.topic === drill.key && standing(state, f.id) === 'new').length : 0
  const more = againDrill(bank, state, drill)
  const fix = still.length > 0 && drill.key !== 'missed'
  const title = n ? (pass ? `You passed test ${n}` : `Test ${n} is not a pass yet`) : right === total ? 'Clean run' : `${right} of ${total} on the first try`
  const line = n ? `${right} of ${total}. You need ${EXAM_PASS} to pass.${pass ? '' : ' Go over what you missed, then try again.'}`
    : right === total ? `${right} of ${total} right on the first try.` : still.length ? `${still.length === 1 ? 'One still needs' : `${still.length} still need`} work.` : `You fixed the ${missed.length === 1 ? 'one' : missed.length} you missed on the second try.`
  const copy = async () => { try { await navigator.clipboard.writeText(missedText(missed, answerText)); setCopyState('ok'); track('mistakes_copied', { count: missed.length }) } catch { setCopyState('fail') } }
  return (
    <main className="drill-score">
      {pass && !again && <Petals />}
      <Road bank={bank} drill={drill} parked><Back onClick={onTopics}>Topics</Back><span>{drill.name}</span></Road>
      <div className="result">
        <div className="result-text">
          <h1 ref={heading} tabIndex={-1}>{title}</h1>
          <p>{line}</p>
          <div className={`actions ${tapSafe}`}>
            {fix && <button type="button" className="go" onClick={() => onStart(fixDrill(state, still))}>Fix the {still.length === 1 ? 'one' : still.length} you missed</button>}
            {more && <button type="button" className={fix ? 'quiet' : 'go'} onClick={() => onStart(more)}>{fresh ? 'More in this topic' : n ? 'Take it again' : drill.key === 'missed' ? `Fix the ${left === 1 ? 'one' : left} left` : 'Practice again'}</button>}
            <button type="button" className={fix || more ? 'quiet' : 'go'} onClick={onTopics}>Back to topics</button>
          </div>
        </div>
        {missed.length > 0 && (
          <section className="missed">
            <h2>What you missed</h2>
            <ul>{missed.map(({ q, fact, given }, i) => {
              const v = pictureOf(q)
              return (
                <li key={`${i}-${q.id}`} className={v ? 'pictured' : ''}>
                  {v && <div className="thumb"><VisualView v={v} /></div>}
                  <div>
                    <h3>{q.q}</h3>
                    {given && q.kind !== 'order' && <p className="picked"><span>You picked</span> {given}</p>}
                    <p className="correct"><span>Right answer</span> {answerText(q)}</p>
                    <Explain text={fact.say} />
                    {fact.note && <p className="small">{fact.note}</p>}
                    {fact.see && <p><SeeLink see={fact.see} /></p>}
                  </div>
                </li>
              )
            })}</ul>
            <button type="button" className="quiet" onClick={copy}>{copyState === 'ok' ? 'Copied' : 'Copy my mistakes'}</button>
            <span className="sr-only" role="status">{copyState === 'ok' ? 'Mistakes copied to clipboard.' : ''}</span>
            {copyState === 'fail' && <p className="alert" role="alert">Could not copy automatically. Your browser blocked clipboard access.</p>}
          </section>
        )}
      </div>
    </main>
  )
}

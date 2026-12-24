import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { DialQ, McQ, OrderQ, PickQ, Question, TapQ, VerdictQ, WheelsQ } from '../data'
import { useTrack } from '../lib/account'
import { choicesFor, dialRight, formatValue, shuffle, targetText, visualText } from '../lib/engine'
import { AnsweredContext, useWatch } from '../lib/signals'
import type { OnAnswer } from '../lib/signals'
import { TopCar } from './Road'
import { SceneView } from './SceneView'
import { useNumberKeys } from './bits'
import { VisualView } from './VisualView'
import { useFresh, useReadFirst } from './fresh'

interface Props<Q = Question> {
  q: Q
  /** Set once the question has been answered. */
  result?: boolean
  /** `given` is what was picked, in words. `ms` is how long it took, and `how` is what happened on the way there. */
  onAnswer: OnAnswer
  /** Element id(s) providing extra context for the question heading (such as why it was picked or a second try). */
  describedBy?: string
  /** When measuring is paused, do not attach input/timing watchers. */
  paused?: boolean
  /** Optional seed so returning from "Back to the rule" keeps choices in the same order. */
  seed?: number
}

const seededRand = (seed: number) => {
  let s = seed | 0 || 1
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
}

/** Questions whose picture shows the right answer once it is locked in. */
export const showsAnswer = (q: Question): boolean => q.kind === 'tap' || q.kind === 'wheels' || q.kind === 'order'

export const QuestionCard = (props: Props) => {
  const { q } = props
  const shownAt = useRef(performance.now())
  const card = useRef<HTMLDivElement>(null)
  /* Before useWatch, so it stops a stray tap before that hears of it. */
  const fresh = useFresh()
  const heading = useReadFirst()
  const watch = useWatch(card, props.result === undefined && !props.paused)
  const p: Parts<Question> = { ...props, onAnswer: (ok, given) => props.onAnswer(ok, given, props.paused ? 0 : Math.round(performance.now() - shownAt.current), watch.take()), onChange: () => { if (!props.paused) watch.change() } }
  const hint = { mc: '', verdict: 'Legal or not?', dial: 'Slide to your answer', order: 'Tap the steps in order', tap: '', wheels: '', pick: '' }[q.kind]
  const sceneInside = q.kind === 'tap' || q.kind === 'wheels'
  const bench = useRef<HTMLDivElement>(null)
  /* For scenes and steps the answer plays out in the picture, so bring the picture to the top. */
  const shows = showsAnswer(q)
  const answered = p.result !== undefined
  useEffect(() => { if (answered && shows) bench.current?.scrollIntoView({ block: 'start' }) }, [answered, shows])
  const moveOn = useContext(AnsweredContext)
  useEffect(() => (answered ? moveOn : undefined), [answered, moveOn])
  return (
    <div className={`question kind-${q.kind} ${fresh}`} data-q={q.id} ref={card}>
      <div className="board">
        <h1 id="question-text" ref={heading} tabIndex={-1} aria-describedby={props.describedBy}>{q.q}</h1>
        {hint && <p>{hint}</p>}
      </div>
      <div className="workbench" ref={bench}>
        {q.visual && !sceneInside && <div className="visual"><VisualView v={q.visual} /></div>}
        <div className="controls">
          {q.kind === 'mc' && <Choices {...p} q={q} />}
          {q.kind === 'verdict' && <Verdict {...p} q={q} />}
          {q.kind === 'dial' && <Dial {...p} q={q} />}
          {q.kind === 'order' && <Order {...p} q={q} />}
          {q.kind === 'tap' && <Tap {...p} q={q} />}
          {q.kind === 'wheels' && <Wheels {...p} q={q} />}
          {q.kind === 'pick' && <Pick {...p} q={q} />}
        </div>
      </div>
    </div>
  )
}

type Parts<Q> = Omit<Props<Q>, 'onAnswer'> & { onAnswer: (ok: boolean, given: string) => void; /** The learner took back or swapped an answer. */ onChange: () => void }
const mark = (done: boolean, ok: boolean, mine: boolean) => (!done ? '' : ok ? 'good' : mine ? 'bad' : 'dim')

const Choices = ({ q, result, seed, onAnswer }: Parts<McQ>) => {
  const [mine, setMine] = useState<number>()
  const list = useMemo(() => shuffle(choicesFor(q), seed !== undefined ? seededRand(seed) : Math.random), [q, seed])
  const done = result !== undefined
  const pick = (i: number) => { if (done) return; setMine(i); onAnswer(list[i].ok, list[i].text) }
  useNumberKeys(list.length, pick)
  return (
    <div className="plates" role="group" aria-labelledby="question-text">
      {list.map((c, i) => (
        <button key={c.text} type="button" className={`plate ${mark(done, c.ok, mine === i)}`} disabled={done} onClick={() => pick(i)}>{c.text}</button>
      ))}
    </div>
  )
}

/** Four pictures, one of them right. */
const Pick = ({ q, result, seed, onAnswer }: Parts<PickQ>) => {
  const [mine, setMine] = useState<number>()
  const list = useMemo(() => shuffle(q.options.map((v, i) => ({ v, ok: i === 0 })), seed !== undefined ? seededRand(seed) : Math.random), [q, seed])
  const done = result !== undefined
  const pick = (i: number) => { if (done) return; setMine(i); onAnswer(list[i].ok, visualText(list[i].v)) }
  useNumberKeys(list.length, pick)
  return (
    <div className="picks" role="group" aria-labelledby="question-text">
      {list.map((o, i) => <button key={i} type="button" data-option={'id' in o.v ? o.v.id : ''} className={`plate ${mark(done, o.ok, mine === i)}`} disabled={done} onClick={() => pick(i)}><VisualView v={o.v} /></button>)}
    </div>
  )
}

const Verdict = ({ q, result, onAnswer }: Parts<VerdictQ>) => {
  const [mine, setMine] = useState<boolean>()
  const done = result !== undefined
  const pick = (v: boolean) => { if (done) return; setMine(v); onAnswer(v === q.legal, v ? 'Legal' : 'Not legal') }
  useNumberKeys(2, (i) => pick(i === 0))
  return (
    <div className="verdict" role="group" aria-labelledby="question-text">
      {[true, false].map((v) => (
        <button key={String(v)} type="button" disabled={done} className={`stamp ${v ? 'yes' : 'no'} ${mark(done, v === q.legal, mine === v)}`} onClick={() => pick(v)}>
          <svg viewBox="0 0 48 48" aria-hidden="true">{v ? <path d="M10 25 20 35 38 13" /> : <path d="M12 12 36 36M36 12 12 36" />}</svg>
          {v ? 'Legal' : 'Not legal'}
        </button>
      ))}
    </div>
  )
}

const firstValue = (q: DialQ) => {
  const mid = q.min + Math.round((q.max - q.min) / 2 / q.step) * q.step
  return Math.abs(mid - q.answer) < q.step / 2 ? mid + q.step : mid
}
const Dial = ({ q, result, onAnswer, onChange }: Parts<DialQ>) => {
  const [v, setV] = useState(() => firstValue(q))
  const done = result !== undefined
  const way = useRef(0)
  /* Turning back counts as a change of mind. */
  const set = (n: number) => { const w = Math.sign(n - v); if (w && way.current && w !== way.current) onChange(); if (w) way.current = w; setV(n) }
  const move = (n: number) => set(Math.max(q.min, Math.min(q.max, Math.round((v + n * q.step) * 100) / 100)))
  const shown = done ? q.answer : v
  const [num, unit] = q.unit === '%' ? [formatValue(shown, '%'), ''] : [shown.toLocaleString('en-US'), q.unit]
  return (
    <div className={`dial ${done ? 'good' : ''}`}>
      {/* From here on the sign shows the right number, which after a miss is not the one picked. */}
      {done && !result && <p className="answer-tag">Right answer</p>}
      <div className={q.unit === 'mph' ? 'limit-sign' : 'distance-sign'}>
        {q.unit === 'mph' && <span>Speed limit</span>}
        <output>{num}{q.unit !== '%' && <span className="sr-only"> {q.unit}</span>}</output>
        {unit && q.unit !== 'mph' && <span aria-hidden="true">{unit}</span>}
      </div>
      <div className="slider">
        <button type="button" aria-label="Less" disabled={done || v <= q.min} onClick={() => move(-1)}>−</button>
        <input type="range" min={q.min} max={q.max} step={q.step} value={shown} disabled={done} aria-labelledby="question-text" aria-valuetext={formatValue(shown, q.unit)}
          onChange={(e) => set(Number(e.target.value))} style={{ ['--fill' as string]: `${((shown - q.min) / (q.max - q.min)) * 100}%` }} />
        <button type="button" aria-label="More" disabled={done || v >= q.max} onClick={() => move(1)}>+</button>
      </div>
      {!done && <button type="button" className="go" onClick={() => onAnswer(dialRight(q, v), formatValue(v, q.unit))}>Lock in {formatValue(v, q.unit)}</button>}
    </div>
  )
}

const Order = ({ q, result, seed, onAnswer, onChange }: Parts<OrderQ>) => {
  const list = useMemo(() => {
    const rand = seed !== undefined ? seededRand(seed) : Math.random
    let l = shuffle(q.steps, rand)
    while (l.every((x, i) => x === q.steps[i])) l = shuffle(q.steps, rand)
    return l
  }, [q, seed])
  const [picked, setPicked] = useState<string[]>([])
  const done = result !== undefined
  const toggle = (s: string) => { if (done) return; if (picked.includes(s)) { onChange(); setPicked(picked.filter((x) => x !== s)) } else setPicked([...picked, s]) }
  useNumberKeys(list.length, (i) => toggle(list[i]))
  const rows = done ? q.steps : list
  return (
    <div className="order">
      {done && !result && <h2>The right order</h2>}
      <ol className="plates">
        {rows.map((s) => {
          const at = picked.indexOf(s)
          const right = q.steps.indexOf(s)
          return (
            <li key={s}>
              <button type="button" disabled={done} aria-pressed={at >= 0} className={`plate step ${done ? (at === right || result ? 'good' : 'moved') : at >= 0 ? 'chosen' : ''}`} onClick={() => toggle(s)}>
                <b aria-hidden={at < 0 && !done}>{done ? right + 1 : at >= 0 ? at + 1 : ''}</b>{s}
              </button>
            </li>
          )
        })}
      </ol>
      {!done && <button type="button" className="go" disabled={picked.length < list.length} onClick={() => onAnswer(picked.every((s, i) => s === q.steps[i]), picked.join(', then '))}>Check my order</button>}
    </div>
  )
}

const Tap = ({ q, result, onAnswer }: Parts<TapQ>) => {
  const [mine, setMine] = useState<string>()
  const [again, setAgain] = useState(0)
  const track = useTrack()
  const done = result !== undefined
  const moves = q.scene.k === 'cross' || q.scene.k === 'round' || q.scene.k === 'hill'
  return (
    <div className="tap-scene">
      <SceneView scene={q.scene} onPick={(id) => { setMine(id); onAnswer(id === q.answer, targetText(q.scene, id)) }} picked={mine} answer={q.answer} reveal={done} playKey={again} />
      {done && moves && <button type="button" className="quiet" onClick={() => { setAgain((n) => n + 1); track('replayed', { rule: q.concept }) }}>Play it again</button>}
    </div>
  )
}

const Wheels = ({ q, result, onAnswer, onChange }: Parts<WheelsQ>) => {
  const [turn, setTurn] = useState(0)
  const done = result !== undefined
  const right = q.answer === 'right' ? 1 : -1
  const shown = done ? right : turn
  const up = q.grade === 'up'
  const say = ['Left', 'Straight', 'Right'][shown + 1]
  /* After answering, the car rolls the way it would with the brakes off and the wheels set correctly. */
  const roll = !done ? '' : up ? (q.curb ? 'translate(9px,14px) rotate(5deg)' : 'translate(30px,34px) rotate(-14deg)') : q.curb ? 'translate(9px,-14px) rotate(6deg)' : 'translate(30px,-34px) rotate(14deg)'
  return (
    <div className="wheels">
      <svg viewBox="0 0 320 250" className="art art-scene" role="img" aria-label={`Car parked ${up ? 'uphill' : 'downhill'} ${q.curb ? 'beside a curb' : 'with no curb'}. Wheels ${say.toLowerCase()}.`}>
        <rect width="320" height="250" rx="16" fill="#8cc59a" /><rect x="30" width="190" height="250" fill="#3a4145" /><path d="M64 0V250" stroke="#ffc72c" strokeWidth="4" />
        {q.curb ? <><rect x="220" width="14" height="250" fill="#dfe6e4" /><rect x="234" width="86" height="250" rx="0" fill="#c9d5d1" /></> : <path d="M220 0V250" stroke="#6b5a48" strokeWidth="8" strokeDasharray="14 8" />}
        <g className="chevrons" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" opacity=".8">
          {[0, 1, 2].map((i) => <path key={i} d={up ? `M88 ${92 + i * 34}l16-16 16 16` : `M88 ${76 + i * 34}l16 16 16-16`} opacity={1 - i * 0.28} />)}
        </g>
        <text x="104" y="206" textAnchor="middle" className="scene-label">{up ? 'Uphill' : 'Downhill'}</text>
        <text x="277" y="30" textAnchor="middle" className="scene-label dark">{q.curb ? 'Curb' : 'No curb'}</text>
        <g transform="translate(178 128)">
          <g className="parked" style={{ transform: roll }}>
            {[-26, 26].map((x) => (
              <g key={x}>
                <g transform={`translate(${x} -30)`}><rect x="-6" y="-14" width="12" height="28" rx="4" fill="#17201d" className="tire" style={{ transform: `rotate(${shown * 32}deg)` }} /></g>
                <rect x={x - 6} y="18" width="12" height="28" rx="4" fill="#17201d" />
              </g>
            ))}
            <TopCar color="#ffc72c" scale={2.1} />
          </g>
        </g>
      </svg>
      <div className="slider">
        <span>Left</span>
        <input type="range" min={-1} max={1} step={1} value={shown} disabled={done} aria-labelledby="question-text" aria-valuetext={say} onChange={(e) => { if (turn) onChange(); setTurn(Number(e.target.value)) }} style={{ ['--fill' as string]: `${(shown + 1) * 50}%` }} />
        <span>Right</span>
      </div>
      {!done && <button type="button" className="go" disabled={turn === 0} onClick={() => onAnswer(turn === right, `Wheels ${say.toLowerCase()}`)}>{turn === 0 ? 'Turn the wheels first' : `Park with wheels ${say.toLowerCase()}`}</button>}
    </div>
  )
}

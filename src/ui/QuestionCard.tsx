import { useEffect, useMemo, useRef, useState } from 'react'
import type { DialQ, McQ, OrderQ, Question, TapQ, VerdictQ, WheelsQ } from '../data'
import { useTrack } from '../lib/account'
import { choicesFor, dialRight, formatValue, shuffle, targetText } from '../lib/engine'
import { TopCar } from './Road'
import { SceneView } from './SceneView'
import { VisualView } from './bits'

interface Props<Q = Question> {
  q: Q
  /** Set once the question has been answered. */
  result?: boolean
  /** `given` is what was picked, in words. `ms` is how long it took. */
  onAnswer: (ok: boolean, given: string, ms: number) => void
}

/** Questions whose picture shows the right answer once it is locked in. */
export const showsAnswer = (q: Question): boolean => q.kind === 'tap' || q.kind === 'wheels' || q.kind === 'order'

export const QuestionCard = (props: Props) => {
  const { q } = props
  const shownAt = useRef(performance.now())
  const p: Parts<Question> = { ...props, onAnswer: (ok, given) => props.onAnswer(ok, given, Math.round(performance.now() - shownAt.current)) }
  const hint = { mc: '', verdict: 'Legal or not?', dial: 'Slide to your answer', order: 'Tap the steps in order', tap: '', wheels: '' }[q.kind]
  const sceneInside = q.kind === 'tap' || q.kind === 'wheels'
  const bench = useRef<HTMLDivElement>(null)
  /* For scenes and steps the answer plays out in the picture, so bring the picture to the top. */
  const shows = showsAnswer(q)
  const answered = p.result !== undefined
  useEffect(() => { if (answered && shows) bench.current?.scrollIntoView({ block: 'start' }) }, [answered, shows])
  return (
    <div className={`question kind-${q.kind}`} data-q={q.id}>
      <div className="board">
        <h1 id="question-text">{q.q}</h1>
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
        </div>
      </div>
    </div>
  )
}

type Parts<Q> = Omit<Props<Q>, 'onAnswer'> & { onAnswer: (ok: boolean, given: string) => void }
const mark = (done: boolean, ok: boolean, mine: boolean) => (!done ? '' : ok ? 'good' : mine ? 'bad' : 'dim')

const Choices = ({ q, result, onAnswer }: Parts<McQ>) => {
  const [mine, setMine] = useState<number>()
  const list = useMemo(() => shuffle(choicesFor(q)), [q])
  const done = result !== undefined
  const pick = (i: number) => { if (done) return; setMine(i); onAnswer(list[i].ok, list[i].text) }
  const latest = useRef(pick)
  latest.current = pick
  useEffect(() => {
    const f = (e: KeyboardEvent) => { const n = Number(e.key) - 1; if (n >= 0 && n < 3 && !e.metaKey && !e.ctrlKey) latest.current(n) }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])
  return (
    <div className="plates" role="group" aria-labelledby="question-text">
      {list.map((c, i) => (
        <button key={c.text} type="button" className={`plate ${mark(done, c.ok, mine === i)}`} disabled={done} onClick={() => pick(i)}>{c.text}</button>
      ))}
    </div>
  )
}

const Verdict = ({ q, result, onAnswer }: Parts<VerdictQ>) => {
  const [mine, setMine] = useState<boolean>()
  const done = result !== undefined
  const pick = (v: boolean) => { setMine(v); onAnswer(v === q.legal, v ? 'Legal' : 'Not legal') }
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
const Dial = ({ q, result, onAnswer }: Parts<DialQ>) => {
  const [v, setV] = useState(() => firstValue(q))
  const done = result !== undefined
  const move = (n: number) => setV(Math.max(q.min, Math.min(q.max, Math.round((v + n * q.step) * 100) / 100)))
  const shown = done ? q.answer : v
  const [num, unit] = q.unit === '%' ? [formatValue(shown, '%'), ''] : [shown.toLocaleString('en-US'), q.unit]
  return (
    <div className={`dial ${done ? (result ? 'good' : 'bad') : ''}`}>
      <div className={q.unit === 'mph' ? 'limit-sign' : 'distance-sign'}>
        {q.unit === 'mph' && <span>Speed limit</span>}
        <output>{num}</output>
        {unit && q.unit !== 'mph' && <span>{unit}</span>}
      </div>
      <div className="slider">
        <button type="button" aria-label="Less" disabled={done || v <= q.min} onClick={() => move(-1)}>−</button>
        <input type="range" min={q.min} max={q.max} step={q.step} value={shown} disabled={done} aria-labelledby="question-text" aria-valuetext={formatValue(shown, q.unit)}
          onChange={(e) => setV(Number(e.target.value))} style={{ ['--fill' as string]: `${((shown - q.min) / (q.max - q.min)) * 100}%` }} />
        <button type="button" aria-label="More" disabled={done || v >= q.max} onClick={() => move(1)}>+</button>
      </div>
      {!done && <button type="button" className="go" onClick={() => onAnswer(dialRight(q, v), formatValue(v, q.unit))}>Lock in {formatValue(v, q.unit)}</button>}
    </div>
  )
}

const Order = ({ q, result, onAnswer }: Parts<OrderQ>) => {
  const list = useMemo(() => {
    let l = shuffle(q.steps)
    while (l.every((x, i) => x === q.steps[i])) l = shuffle(q.steps)
    return l
  }, [q])
  const [picked, setPicked] = useState<string[]>([])
  const done = result !== undefined
  const toggle = (s: string) => setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))
  const rows = done ? q.steps : list
  return (
    <div className="order">
      <ol className="plates">
        {rows.map((s) => {
          const at = picked.indexOf(s)
          const right = q.steps.indexOf(s)
          return (
            <li key={s}>
              <button type="button" disabled={done} aria-pressed={at >= 0} className={`plate step ${done ? (at === right || result ? 'good' : 'bad') : at >= 0 ? 'chosen' : ''}`} onClick={() => toggle(s)}>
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

const Wheels = ({ q, result, onAnswer }: Parts<WheelsQ>) => {
  const [turn, setTurn] = useState(0)
  const done = result !== undefined
  const right = q.answer === 'right' ? 1 : -1
  const shown = done ? right : turn
  const up = q.grade === 'up'
  const say = ['Left', 'Straight', 'Right'][turn + 1]
  /* After answering, the car rolls the way it would with the brakes off and the wheels set correctly. */
  const roll = !done ? '' : up ? (q.curb ? 'translate(9px,14px) rotate(5deg)' : 'translate(30px,34px) rotate(-14deg)') : 'translate(9px,-14px) rotate(6deg)'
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
        <input type="range" min={-1} max={1} step={1} value={shown} disabled={done} aria-labelledby="question-text" aria-valuetext={say} onChange={(e) => setTurn(Number(e.target.value))} style={{ ['--fill' as string]: `${(shown + 1) * 50}%` }} />
        <span>Right</span>
      </div>
      {!done && <button type="button" className="go" disabled={turn === 0} onClick={() => onAnswer(turn === right, `Wheels ${say.toLowerCase()}`)}>{turn === 0 ? 'Turn the wheels first' : `Park with wheels ${say.toLowerCase()}`}</button>}
    </div>
  )
}

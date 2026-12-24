import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import type { Point } from '../../brain/mind'
import { EXAM_LEN, EXAM_PASS } from '../../lib/engine'
import { between, count, pct, two } from '../../lib/say'
import { dayStarts, reaches } from './insight'

/* The dashboard's charts. Each one can be read with a mouse, a finger, the arrow keys or a table. */

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** The numbers behind a chart, as a table. */
export const Numbers = ({ label = 'See the numbers', head, rows }: { label?: string; head: string[]; rows: (string | number)[][] }) => (
  <details className="numbers">
    <summary>{label}</summary>
    <div><table><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j ? <td key={j}>{c}</td> : <th key={j} scope="row">{c}</th>))}</tr>)}</tbody></table></div>
  </details>
)

/** Picks one item of a chart: the one nearest to the pointer or finger, or with the arrow keys. */
const useScrub = (n: number, nearest: (x: number, width: number) => number) => {
  const [picked, setPicked] = useState<number>()
  const box = useRef<HTMLDivElement>(null)
  const rect = useRef<DOMRect | null>(null)
  const at = picked === undefined || !n ? undefined : Math.min(picked, n - 1)
  const measure = () => { rect.current = box.current?.getBoundingClientRect() ?? null }
  const pickAt = (e: PointerEvent, fresh = false) => {
    if (fresh || !rect.current) measure()
    const r = rect.current
    if (!r || !r.width) return
    setPicked(clamp(nearest(e.clientX - r.left, r.width), 0, n - 1))
  }
  useEffect(() => {
    const clear = () => { rect.current = null }
    addEventListener('resize', clear)
    addEventListener('scroll', clear, { passive: true })
    return () => { removeEventListener('resize', clear); removeEventListener('scroll', clear) }
  }, [])
  /* After a tap the note stays, until something else is tapped. */
  useEffect(() => {
    if (picked === undefined) return
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setPicked(undefined) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [picked === undefined]) // eslint-disable-line
  return {
    at, box,
    bind: {
      onPointerEnter: measure,
      onPointerDown: (e: PointerEvent) => pickAt(e, true),
      onPointerMove: (e: PointerEvent) => pickAt(e, false),
      onPointerLeave: (e: PointerEvent) => { rect.current = null; if (e.pointerType === 'mouse') setPicked(undefined) },
    },
    keys: (label: string, say: (i: number) => string) => (
      <input type="range" className="keys" min={0} max={Math.max(0, n - 1)} step={1} value={at ?? n - 1} aria-label={label} aria-valuetext={say(at ?? n - 1)}
        onFocus={() => setPicked((p) => p ?? n - 1)} onBlur={() => setPicked(undefined)} onChange={(e) => setPicked(Number(e.target.value))} />
    ),
  }
}
/** The note beside the picked item. It stays inside the chart. */
const Tip = ({ x, children }: { x: string; children: ReactNode }) => <div className="tip" aria-hidden="true" style={{ left: `clamp(0px, calc(${x} - 96px), calc(100% - 192px))` }}>{children}</div>

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null)
  const [w, set] = useState(0)
  useEffect(() => { const o = new ResizeObserver(([e]) => set(Math.round(e.contentRect.width))); o.observe(ref.current!); return () => o.disconnect() }, [])
  return [ref, w] as const
}

/* ---------- The speedometer ---------- */

const ARC = Math.PI * 100
/** Chance to pass, with the likely range as a band. Without a value the needle rests. */
export const Speedo = ({ value, low = 0, high = 0 }: { value?: number; low?: number; high?: number }) => (
  <svg viewBox="0 -8 260 158" className="speedo" role="img" aria-label={value === undefined ? 'No forecast yet' : `${pct(value)}, likely ${between(low, high)}`}>
    <path d="M30 124A100 100 0 0 1 230 124" className="ring" />
    <path d="M30 124A100 100 0 0 1 230 124" className="likely" strokeDasharray={`${Math.max(1, ARC * (high - low))} ${ARC * 2}`} strokeDashoffset={-ARC * low} opacity={value === undefined ? 0 : 1} />
    {Array.from({ length: 11 }, (_, i) => <path key={i} d={i % 5 ? 'M46 124H54' : 'M44 124H60'} className="tick" transform={`rotate(${i * 18} 130 124)`} />)}
    <text x="30" y="146" textAnchor="middle">0%</text><text x="130" y="6" textAnchor="middle">50%</text><text x="230" y="146" textAnchor="middle">100%</text>
    <g className="pointer" style={{ transform: `rotate(${(value ?? 0) * 180}deg)`, transformOrigin: '130px 124px' }}><path d="M130 119 58 124 130 129Z" /></g>
    <circle cx="130" cy="124" r="10" className="hub" />
  </svg>
)

/* ---------- The chance to pass, answer by answer ---------- */

const H = 196
const PAD = { top: 12, right: 54, bottom: 30, left: 48 }
const DAY_SHORT = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
const MONTH_DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const MOMENT_FMT = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const dayName = (at: number, now: number) => (now - at < 6 * 86_400_000 ? DAY_SHORT.format(at) : MONTH_DAY.format(at))
const moment = (at: number) => MOMENT_FMT.format(at)

export const PassLine = ({ line, now, when }: { line: Point[]; now: number; when: string }) => {
  const [ref, w] = useWidth()
  const first = line[0], last = line[line.length - 1]
  const plot = Math.max(1, w - PAD.left - PAD.right), tall = H - PAD.top - PAD.bottom
  const x = (p: Point) => PAD.left + ((p.n - first.n) / Math.max(1, last.n - first.n)) * plot
  const y = (p: number) => PAD.top + (1 - p) * tall
  const { at, box, bind, keys } = useScrub(line.length, (px) => { let best = 0; line.forEach((p, i) => { if (Math.abs(x(p) - px) < Math.abs(x(line[best]) - px)) best = i }); return best })
  const starts = useMemo(() => dayStarts(line), [line])
  const nowHour = Math.floor(now / 3_600_000)
  const geom = useMemo(() => {
    if (!w) return null
    const path = (f: (p: Point) => number, of = line) => of.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(f(p)).toFixed(1)}`).join('')
    const days: { i: number; x: number; label: string }[] = []
    for (const d of starts) {
      const dx = x(line[d.i])
      if (!days.length || dx - days[days.length - 1].x > 46) days.push({ i: d.i, x: dx, label: dayName(d.at, now) })
    }
    return {
      band: `${path((q) => q.high)}${path((q) => q.low, [...line].reverse()).replace('M', 'L')}Z`,
      line: path((q) => q.pass),
      days,
    }
  }, [line, starts, w, nowHour]) // eslint-disable-line
  const p = at === undefined ? undefined : line[at]
  return (
    <figure className="chart">
      <div ref={ref} className="plot-box">
        <div ref={box} className="plot" style={{ height: H }} {...bind}>
          {w > 0 && geom && (
            <svg width={w} height={H} aria-hidden="true">
              {[0, 0.5, 1].map((v) => <g key={v}><path d={`M${PAD.left} ${y(v)}H${w - PAD.right}`} className={v ? 'grid' : 'base'} /><text x={PAD.left - 8} y={y(v) + 5} textAnchor="end">{v * 100}%</text></g>)}
              {geom.days.map((d) => <text key={d.i} x={d.x} y={H - 6} textAnchor="start">{d.label}</text>)}
              <path d={geom.band} className="band" />
              <path d={geom.line} className="line" />
              {p && <path d={`M${x(p)} ${PAD.top}V${H - PAD.bottom}`} className="cross" />}
              <circle cx={x(p ?? last)} cy={y((p ?? last).pass)} r="5" className="dot" />
              {!p && <text x={x(last) + 11} y={y(last.pass) + 5} className="end">{pct(last.pass)}</text>}
            </svg>
          )}
          {p && <Tip x={`${x(p)}px`}><strong>{pct(p.pass)}</strong><span>Likely {between(p.low, p.high)}</span><span>{moment(p.at)}, answer {p.n.toLocaleString('en-US')}</span></Tip>}
          {keys(`Chance to pass ${when}, answer by answer`, (i) => `After ${count(line[i].n, 'answer')}, ${moment(line[i].at)}: ${pct(line[i].pass)}, likely ${between(line[i].low, line[i].high)}`)}
        </div>
      </div>
    </figure>
  )
}

/* ---------- The 20 practice tests ---------- */

export const TestColumns = ({ tests }: { tests: { score: number; pass: number }[] }) => {
  const { at, box, bind, keys } = useScrub(tests.length, (px, width) => Math.floor((px / width) * tests.length))
  const up = (score: number) => `${(score / EXAM_LEN) * 100}%`
  return (
    <figure className="chart columns">
      <ul className="legend"><li><i className="over" />Reaches {EXAM_PASS}</li><li><i />Not yet</li><li><i className="dash-key" />{EXAM_PASS} right, the pass mark</li></ul>
      <div className="with-axis">
        <div className="axis" aria-hidden="true">{[EXAM_LEN, EXAM_PASS, 0].map((v) => <span key={v} style={{ bottom: up(v) }}>{v}</span>)}</div>
        <div ref={box} className="plot" {...bind}>
          <div className="bars">{tests.map((t, i) => <div key={i} className={at === i ? 'on' : ''}><i className={reaches(t.score) ? 'over' : ''} style={{ height: up(t.score) }} /></div>)}</div>
          <div className="mark" style={{ bottom: up(EXAM_PASS) }} />
          {at !== undefined && <Tip x={`${((at + 0.5) / tests.length) * 100}%`}><strong>{tests[at].score.toFixed(1)} of {EXAM_LEN}</strong><span>Test {at + 1}</span><span>{pct(tests[at].pass)} chance to pass it</span></Tip>}
          {keys('Expected score for each practice test', (i) => `Test ${i + 1}: ${tests[i].score.toFixed(1)} of ${EXAM_LEN}, ${pct(tests[i].pass)} chance to pass it`)}
        </div>
        <ol aria-hidden="true">{tests.map((_, i) => <li key={i}>{i + 1}</li>)}</ol>
      </div>
      <figcaption>Test number</figcaption>
    </figure>
  )
}

/* ---------- Small marks for lists ---------- */

/** A thin bar beside a number. */
export const Bar = ({ share }: { share: number }) => <i className="bar" aria-hidden="true"><b style={{ width: `${clamp(share, 0, 1) * 100}%` }} /></i>

/** From now to test day, on a line from 0 to 100%. */
export const Drop = ({ from, to }: { from: number; to: number }) => (
  <i className="drop" aria-hidden="true"><b style={{ left: `${to * 100}%`, width: `${Math.max(0, from - to) * 100}%` }} /><u style={{ left: `${to * 100}%` }} /><s style={{ left: `${from * 100}%` }} /></i>
)

/** A value with its likely range, left or right of a middle line that means "no difference". */
export const RangeTrack = ({ value, low, high, most, sure }: { value: number; low: number; high: number; /** The value at both ends of the track. */ most: number; sure: boolean }) => {
  const pos = (v: number) => `${50 + (clamp(v, -most, most) / most) * 50}%`
  return <i className={`range ${sure ? (value > 0 ? 'up' : 'down') : ''}`} aria-hidden="true"><em /><b style={{ left: pos(low), right: `calc(100% - ${pos(high)})` }} /><s style={{ left: pos(value) }} /></i>
}
/** What the models said and what came true, on a line from 0 to 100%. */
export const SaidTrack = ({ said, came, low, high }: { said: number; came: number; low: number; high: number }) => (
  <i className="range said" aria-hidden="true"><b style={{ left: `${low * 100}%`, right: `${100 - high * 100}%` }} /><s style={{ left: `${came * 100}%` }} /><u style={{ left: `${said * 100}%` }} /></i>
)

/* ---------- The networks at work ---------- */

/** The numbers a network keeps, as bars up and down from zero. */
export const Equalizer = ({ values }: { values: Float32Array }) => {
  const { at, box, bind, keys } = useScrub(values.length, (px, width) => Math.floor((px / width) * values.length))
  return (
    <figure className="chart equalizer">
      <div ref={box} className="plot" {...bind}>
        <div className="bars">{[...values].map((v, i) => <div key={i} className={at === i ? 'on' : ''}><i className={v < 0 ? 'down' : ''} style={{ transform: `scaleY(${clamp(Math.abs(v), 0.02, 1).toFixed(3)})` }} /></div>)}</div>
        {at !== undefined && <Tip x={`${((at + 0.5) / values.length) * 100}%`}><strong>{two(values[at])}</strong><span>Number {at + 1} of {values.length}</span></Tip>}
        {keys('The numbers the recurrent network keeps about you', (i) => `Number ${i + 1}: ${two(values[i])}`)}
      </div>
    </figure>
  )
}

/** One layer of a network: a cell for each unit, stronger color when it is more active. */
export const Layer = ({ values, name }: { values: Float32Array; name: string }) => {
  const most = Math.max(0.001, ...[...values].map(Math.abs)), active = [...values].filter((v) => Math.abs(v) > most * 0.1).length
  const { at, box, bind, keys } = useScrub(values.length, (px, width) => Math.floor((px / width) * values.length))
  return (
    <div className="layer">
      <p>{name}<span>{active} of {values.length} active</span></p>
      <div ref={box} className="plot" {...bind}>
        <div className="cells">{[...values].map((v, i) => <i key={i} className={`${v < 0 ? 'down' : ''} ${at === i ? 'on' : ''}`} style={{ opacity: 0.08 + 0.92 * (Math.abs(v) / most) }} />)}</div>
        {at !== undefined && <Tip x={`${((at + 0.5) / values.length) * 100}%`}><strong>{two(values[at])}</strong><span>{name}, number {at + 1}</span></Tip>}
        {keys(name, (i) => `Number ${i + 1}: ${two(values[i])}`)}
      </div>
    </div>
  )
}

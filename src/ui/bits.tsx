import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { handbookLink } from '../data'
import type { Visual } from '../data'
import { useTrack } from '../lib/account'
import { Hand, Lines, Signal } from './Road'
import { SceneView } from './SceneView'
import { Sign } from './Sign'

export const VisualView = ({ v, demo, playKey }: { v: Visual; demo?: boolean; playKey?: number }) => {
  switch (v.t) {
    case 'sign': return <Sign id={v.id} />
    case 'signal': return <Signal id={v.id} />
    case 'lines': return <Lines id={v.id} />
    case 'hand': return <Hand id={v.id} />
    case 'scene': return <SceneView scene={v.scene} reveal={demo} playKey={playKey} />
  }
}

export const HandbookLink = ({ page }: { page: number }) => {
  const track = useTrack()
  return <a className="handbook" href={handbookLink(page)} target="_blank" rel="noreferrer" onClick={() => track('handbook_opened', { page })}>Handbook page {page}</a>
}

/** Speedometer: rules known out of all rules. */
export const Gauge = ({ value, max }: { value: number; max: number }) => {
  const f = Math.max(0, Math.min(1, value / max))
  const arc = Math.PI * 84
  return (
    <svg viewBox="0 0 220 132" className="gauge" role="img" aria-label={`${value} of ${max} rules known`}>
      <path d="M26 116A84 84 0 0 1 194 116" fill="none" stroke="#cfdcd8" strokeWidth="16" strokeLinecap="round" />
      <path d="M26 116A84 84 0 0 1 194 116" fill="none" stroke="#00694e" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${arc * f} ${arc}`} opacity={f ? 1 : 0} className="gauge-fill" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d="M44 116H52" stroke="#51605b" strokeWidth="3" transform={`rotate(${i * 22.5} 110 116)`} />)}
      <g className="needle" style={{ transform: `rotate(${f * 180}deg)`, transformOrigin: '110px 116px' }}><path d="M110 111 50 116 110 121Z" fill="#c8321f" /></g>
      <circle cx="110" cy="116" r="10" fill="#17201d" />
    </svg>
  )
}

/** A short burst of California poppy petals. */
export const Petals = () => {
  const bits = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.7, dur: 2 + Math.random() * 1.6, turn: 200 + Math.random() * 700, color: ['#ff8a1f', '#ffc72c', '#ffa73d', '#ffffff'][i % 4], size: 9 + Math.random() * 10,
  })), [])
  return (
    <div className="petals" aria-hidden="true">
      {bits.map((b, i) => <i key={i} style={{ left: `${b.left}%`, width: b.size, height: b.size * 1.3, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, ['--turn' as string]: `${b.turn}deg` }} />)}
    </div>
  )
}

export const Back = ({ onClick, children = 'Home' }: { onClick: () => void; children?: ReactNode }) => (
  <button type="button" className="back" onClick={onClick}>
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M12 4 6 10l6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>{children}
  </button>
)

/** A recovery code with a copy button. */
export const CodeBox = ({ code }: { code: string }) => {
  const [copied, setCopied] = useState(false)
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied(true) } catch { setCopied(false) } }
  return <div className="code-box"><output>{code}</output><button type="button" className="quiet" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></div>
}

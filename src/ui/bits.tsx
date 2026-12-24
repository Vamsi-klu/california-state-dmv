import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { handbookLink } from '../data'
import type { Visual } from '../data'
import { useTrack } from '../lib/account'
import { seeLink } from '../lib/bank'
import { Hand, HandLight, Lines, Signal } from './Road'
import { RoadSign, Shape } from './RoadSign'
import { SceneView } from './SceneView'
import { Sign } from './Sign'

export const VisualView = ({ v, demo, playKey }: { v: Visual; demo?: boolean; playKey?: number }) => {
  switch (v.t) {
    case 'sign': return <Sign id={v.id} />
    case 'signal': return <Signal id={v.id} />
    case 'lines': return <Lines id={v.id} />
    case 'hand': return <Hand id={v.id} />
    case 'scene': return <SceneView scene={v.scene} reveal={demo} playKey={playKey} />
    case 'road': return <RoadSign id={v.id} />
    case 'shape': return <Shape id={v.id} />
    case 'hand-light': return <HandLight />
  }
}

export const HandbookLink = ({ page }: { page: number }) => {
  const track = useTrack()
  return <a className="handbook" href={handbookLink(page)} target="_blank" rel="noreferrer" onClick={() => track('handbook_opened', { page })}>Handbook page {page}</a>
}

/** Opens DMV's web handbook at the heading a fact comes from. */
export const SeeLink = ({ see }: { see: [string, string] }) => {
  const track = useTrack()
  return <a className="handbook" href={seeLink(see)} target="_blank" rel="noreferrer" onClick={() => track('handbook_opened', { see: see[1] })}>Handbook: {see[1].replace(/:$/, '')}</a>
}

/** Speedometer: rules known out of all rules. */
export const Gauge = ({ value, max }: { value: number; max: number }) => {
  const f = Math.max(0, Math.min(1, value / max))
  const arc = Math.PI * 84
  return (
    <svg viewBox="0 0 220 132" className="gauge" role="img" aria-label={`${value} of ${max} rules known`}>
      <path d="M26 116A84 84 0 0 1 194 116" fill="none" stroke="var(--line)" strokeWidth="16" strokeLinecap="round" />
      <path d="M26 116A84 84 0 0 1 194 116" fill="none" stroke="var(--bar)" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${arc * f} ${arc}`} opacity={f ? 1 : 0} className="gauge-fill" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d="M44 116H52" stroke="var(--muted)" strokeWidth="3" transform={`rotate(${i * 22.5} 110 116)`} />)}
      <g className="needle" style={{ transform: `rotate(${f * 180}deg)`, transformOrigin: '110px 116px' }}><path d="M110 111 50 116 110 121Z" fill="var(--needle)" /></g>
      <circle cx="110" cy="116" r="10" fill="var(--ink)" />
    </svg>
  )
}

/** A short burst of California poppy petals. */
export const Petals = () => {
  const [gone, setGone] = useState(false)
  const bits = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.7, dur: 2 + Math.random() * 1.6, turn: 200 + Math.random() * 700, color: ['#ff8a1f', '#ffc72c', '#ffa73d', '#ffffff'][i % 4], size: 9 + Math.random() * 10,
  })), [])
  useEffect(() => { const t = setTimeout(() => setGone(true), 4500); return () => clearTimeout(t) }, [])
  if (gone) return null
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

/** One step back while studying: to the card or question before this one. */
export const StepBack = ({ onClick, children = 'Back' }: { onClick?: () => void; children?: ReactNode }) => (
  <button type="button" className="step-back" disabled={!onClick} onClick={onClick}>
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M16 10H4M9 5l-5 5 5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>{children}
  </button>
)

/** The left and right arrow keys turn the pages. */
export const useArrows = (back?: () => void, next?: () => void) => {
  const latest = useRef({ back, next })
  latest.current = { back, next }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector('dialog[open]') || (e.target as Element).closest?.('input, textarea, select')) return
      if (e.key === 'ArrowLeft') latest.current.back?.(); else if (e.key === 'ArrowRight') latest.current.next?.()
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])
}

/** The number keys pick an answer. Ignored while a modal or text field is active. */
export const useNumberKeys = (count: number, pick: (i: number) => void) => {
  const latest = useRef(pick)
  latest.current = pick
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector('dialog[open]')) return
      const el = e.target instanceof Element ? e.target : null
      if (el?.closest('textarea, select, [contenteditable="true"]')) return
      if (el instanceof HTMLInputElement && !['radio', 'checkbox', 'button', 'submit'].includes(el.type)) return
      if (!/^[1-9]$/.test(e.key)) return
      const n = Number(e.key) - 1
      if (n >= 0 && n < count) latest.current(n)
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [count])
}

/** Says "Loading" when it takes longer than half a second. Before that the words would only flicker. */
export const Loading = ({ className = 'page' }: { className?: string }) => {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), 500); return () => clearTimeout(t) }, [])
  return <main className={className}><p className="loading" role="status">{slow && 'Loading'}</p></main>
}

/** A recovery code with a copy button. */
export const CodeBox = ({ code }: { code: string }) => {
  const [copyState, setCopyState] = useState<'' | 'ok' | 'fail'>('')
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopyState('ok') } catch { setCopyState('fail') } }
  return (
    <div className="code-box">
      <output>{code}</output>
      <button type="button" className="quiet" onClick={copy}>{copyState === 'ok' ? 'Copied' : 'Copy'}</button>
      <span className="sr-only" role="status">{copyState === 'ok' ? 'Recovery code copied.' : ''}</span>
      {copyState === 'fail' && <p className="alert copy-err" role="alert">Could not copy automatically. Select the code and copy it.</p>}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { localDate, freshState } from '../lib/engine'
import type { Instructor } from '../lib/instructor'
import { Dashboard } from '../screens/Dashboard'
import { DemoLearner, demoBank, simulate } from '../ui/charts/demo'

const test = () => { const d = new Date(Date.now() + 4 * 86_400_000); d.setHours(10, 0, 0, 0); return d.getTime() }

/** Development only: the dashboard with a made-up learner. #/dashboard-demo, or ?n=12#/dashboard-demo for 12 answers. */
export const DashboardDemo = () => {
  const [n, setN] = useState(() => Number(new URLSearchParams(location.search).get('n') ?? 400))
  const [who, setWho] = useState<DemoLearner>()
  const [tick, setTick] = useState(0)
  const [going, setGoing] = useState(false)
  const [paused, setPaused] = useState(false)
  const when = useRef(test())
  useEffect(() => { setWho(undefined); setGoing(false); const id = setTimeout(() => setWho(simulate(n, Date.now(), when.current)), 30); return () => clearTimeout(id) }, [n])
  const more = () => { who?.answer(Date.now()); setTick((t) => t + 1) }
  useEffect(() => { if (!going) return; const id = setInterval(more, 1000); return () => clearInterval(id) }, [going, who]) // eslint-disable-line
  const instructor: Instructor = { mind: who?.mind, tick, recent: who?.recent ?? [], test: when.current, paused }
  return (
    <>
      <aside style={{ position: 'sticky', top: 0, zIndex: 9, display: 'flex', flexWrap: 'wrap', gap: '0 14px', alignItems: 'center', padding: '6px 16px', background: '#ffc72c', fontWeight: 700 }}>
        <span>Simulated learner, not real data. Answers:</span>
        {[0, 12, 400].map((x) => <button key={x} type="button" className="quiet" onClick={() => setN(x)}>{x}</button>)}
        <button type="button" className="quiet" onClick={more}>Add one</button>
        <button type="button" className="quiet" aria-pressed={going} onClick={() => setGoing(!going)}>{going ? 'Stop' : 'One a second'}</button>
      </aside>
      <Dashboard instructor={instructor} bank={demoBank} state={{ ...freshState(), testDate: localDate(new Date(when.current)) }} today={localDate()} onDrive={more} onPause={setPaused}
        onErase={async () => { await new Promise((r) => setTimeout(r, 500)); setN(0) }} onHome={() => setN(0)} />
    </>
  )
}

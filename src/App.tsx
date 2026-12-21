import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { advance, answer, buildDay, buildExam, currentDay, dayStatus, finishSession, freshState, lessonQueue, load, openingLesson, pickQuestion, record, save, startSession } from './lib/engine'
import type { DayNo, Session, State } from './lib/engine'
import { useRoute, useToday } from './lib/hooks'
import { setSound } from './lib/sound'
import { Home } from './screens/Home'
import { Exam } from './screens/Exam'
import { Lesson } from './screens/Lesson'
import { Notebook } from './screens/Notebook'
import { Numbers } from './screens/Numbers'
import { Quiz } from './screens/Quiz'
import { Result } from './screens/Result'

export const App = () => {
  const [state, setState] = useState<State>(() => load())
  const [route, go] = useRoute()
  const today = useToday()
  const [last, setLast] = useState<Session>()
  const first = useRef(true)

  useEffect(() => { if (first.current) { first.current = false; return } save(state) }, [state])
  useEffect(() => setSound(state.sound), [state.sound])
  /* Two tabs open: pick up what the other one saved. */
  useEffect(() => {
    const f = (e: StorageEvent) => { if (e.key === 'dmv-road-trip') setState(load()) }
    addEventListener('storage', f)
    return () => removeEventListener('storage', f)
  }, [])

  const patch = useCallback((p: Partial<State>) => setState((s) => ({ ...s, ...p })), [])
  const home = useCallback(() => go(''), [go])
  const day = currentDay(state)

  const startDay = (d: DayNo) => {
    if (state.session?.kind !== 'day' || state.session.day !== d) setState((s) => startSession(s, 'day', buildDay(s, d, today), d))
    go('quiz', route === 'lesson')
  }
  const drive = () => {
    if (state.session?.kind === 'day') { patch({ session: { ...state.session, leg: state.leg } }); go('quiz'); return }
    if (dayStatus(state, day, today) !== 'open') return
    if (openingLesson(state, today).length) go('lesson')
    else startDay(day)
  }
  const startExam = () => { setState((s) => startSession(s, 'exam', buildExam(s))); go('quiz') }
  const finish = () => {
    setLast(state.session)
    setState((s) => (s.session ? finishSession(s, today) : s))
    go('result', true)
  }

  /* Links to a screen that has nothing to show go home. */
  const lost = (route === 'quiz' && !state.session) || (route === 'result' && !last)
  useEffect(() => { if (lost) go('', true) }, [lost, go])

  const pick = useMemo(() => (id: string) => pickQuestion(state, id), [state])

  if (lost) return null
  switch (route) {
    case 'quiz': return (
      <Quiz key={`${state.session!.kind}${state.session!.day ?? ''}`} session={state.session!} reason={state.reason}
        onAnswer={(ok) => setState((s) => answer(s, ok, today))} onNext={() => setState(advance)} onFinish={finish} onLeave={home} />
    )
    case 'lesson': case 'fix': return (
      <Lesson key={route} ids={route === 'fix' ? lessonQueue(state, today, true) : openingLesson(state, today)} pick={pick} onProve={(q, ok) => setState((s) => record(s, q, ok, today, 'lesson'))} onLeave={home}
        done={route === 'lesson' && dayStatus(state, day, today) === 'open' ? { label: `Start day ${day}`, go: () => startDay(day) } : { label: 'Back home', go: home }} />
    )
    case 'result': return <Result session={last!} state={state} onHome={home} />
    case 'notebook': return <Notebook state={state} today={today} onFix={() => go('fix')} onHome={home} />
    case 'numbers': return <Numbers onHome={home} />
    case 'exam': return <Exam state={state} onStart={startExam} onResume={() => go('quiz')} onHome={home} />
    default: return (
      <Home state={state} today={today} patch={patch} drive={drive} go={go} replace={(s) => { setState(s); setLast(undefined) }} reset={() => { setState(freshState()); setLast(undefined) }} />
    )
  }
}

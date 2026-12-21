import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { advance, answer, currentDay, dayStatus, finishSession, freshState, lessonQueue, load, markStudied, openingLesson, pickQuestion, pieces, planFor, record, save, startDay, startTest } from './lib/engine'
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
  const [round, setRound] = useState(0)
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

  const begin = (d: DayNo) => {
    if (state.session?.day !== d) setState((s) => startDay(s, d, today))
    go('quiz', route === 'lesson')
  }
  const drive = () => {
    if (state.session?.day) { patch({ session: { ...state.session, leg: state.session.kind === 'study' ? state.leg : state.session.leg } }); go('quiz'); return }
    if (dayStatus(state, day, today) !== 'open') return
    if (openingLesson(state, today).length) go('lesson')
    else begin(day)
  }
  const startExam = () => { setState((s) => startTest(s, today)); go('quiz') }
  const finish = () => {
    setLast(state.session)
    setState((s) => finishSession(s, today))
    go('result', true)
  }

  /* Links to a screen that has nothing to show go home. */
  const lost = (route === 'quiz' && !state.session) || (route === 'result' && !last)
  useEffect(() => { if (lost) go('', true) }, [lost, go])

  const pick = useMemo(() => (id: string) => pickQuestion(state, id, 'coach'), [state])
  const waiting = lessonQueue(state, today, true)

  if (lost) return null
  switch (route) {
    case 'quiz': return (
      <Quiz key={`${state.session!.kind}${state.session!.day ?? ''}`} session={state.session!} reason={state.reason}
        shown={state.session!.day ? pieces(state, state.session!.day) : { shown: 0, of: 36 }} onStudied={() => setState((s) => markStudied(s, today))}
        onAnswer={(ok, given) => setState((s) => answer(s, ok, today, given))} onNext={() => setState(advance)} onFinish={finish} onLeave={home} />
    )
    case 'lesson': case 'fix': return (
      <Lesson key={`${route}${round}`} ids={route === 'fix' ? waiting : openingLesson(state, today)} concepts={state.concepts} pick={pick}
        onProve={(q, ok, given) => setState((s) => record(s, q, ok, today, 'coach', given))} onMore={() => { setRound((n) => n + 1); window.scrollTo(0, 0) }} onLeave={home}
        done={route === 'lesson' && dayStatus(state, day, today) === 'open' ? { label: planFor(day).kind === 'test' ? `Start ${planFor(day).title.toLowerCase()}` : `Start day ${day}`, go: () => begin(day) } : { label: 'Back home', go: home }} />
    )
    case 'result': return <Result session={last!} waiting={waiting.length} onCoach={() => go('fix', true)} onHome={home} />
    case 'notebook': return <Notebook state={state} today={today} onFix={() => go('fix')} onHome={home} />
    case 'numbers': return <Numbers onHome={home} />
    case 'exam': return <Exam state={state} onStart={startExam} onResume={() => go('quiz')} onHome={home} />
    default: return (
      <Home state={state} today={today} patch={patch} drive={drive} go={go} replace={(s) => { setState(s); setLast(undefined) }} reset={() => { setState(freshState()); setLast(undefined) }} />
    )
  }
}

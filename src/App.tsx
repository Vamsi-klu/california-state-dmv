import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, TrackContext, api, forgetDevice, remember, remembered, settle, useAccountState } from './lib/account'
import type { Account, SignedIn } from './lib/account'
import { advance, answer, currentDay, dayStatus, finishSession, freshState, lessonQueue, markStudied, openingLesson, pickQuestion, pieces, planFor, record, sessionScore, startDay, startTest, studyCard } from './lib/engine'
import type { DayNo, Session, State } from './lib/engine'
import { useRoute, useToday } from './lib/hooks'
import { setSound } from './lib/sound'
import { Activity } from './screens/Activity'
import { Exam } from './screens/Exam'
import { Home } from './screens/Home'
import { Lesson } from './screens/Lesson'
import { Login } from './screens/Login'
import { Notebook } from './screens/Notebook'
import { Numbers } from './screens/Numbers'
import { Quiz } from './screens/Quiz'
import { Result } from './screens/Result'

/** Shows the login page until someone is signed in. */
export const App = () => {
  const [user, setUser] = useState<Account | null>(remembered)
  const [checking, setChecking] = useState(!user)
  const [note, setNote] = useState<string>()

  /* No name saved in this browser, but the login cookie may still be good. */
  useEffect(() => {
    if (!checking) return
    let live = true
    api<SignedIn>('me').then((r) => { if (live) { settle(r); setUser(r.user) } })
      .catch((e: ApiError) => { if (live && e.status !== 401) setNote(e.message) })
      .finally(() => { if (live) setChecking(false) })
    return () => { live = false }
  }, []) // eslint-disable-line

  const signedOut = useCallback((message?: string) => { remember(null); setNote(message); setUser(null) }, [])

  if (checking) return <main className="checking" role="status" aria-label="Loading" />
  if (!user) return <Login note={note} onIn={(a) => { history.replaceState(null, '', '#/'); setNote(undefined); setUser(a) }} />
  return <Trip key={user.id} user={user} onSignedOut={signedOut} />
}

const Trip = ({ user, onSignedOut }: { user: Account; onSignedOut: (message?: string) => void }) => {
  const expired = useCallback(() => onSignedOut('Your login has ended. Log in again, your progress is safe.'), [onSignedOut])
  const { state, setState, track, status, finish: sendAll } = useAccountState(user, expired)
  const [route, go] = useRoute()
  const today = useToday()
  const [last, setLast] = useState<Session>()
  const [round, setRound] = useState(0)

  useEffect(() => setSound(state.sound), [state.sound])
  const logged = useRef('')
  useEffect(() => { const name = route || 'home'; if (logged.current !== name) { logged.current = name; track('screen', { name }) } }, [route, track])

  const patch = useCallback((p: Partial<State>) => setState((s) => ({ ...s, ...p })), [setState])
  const home = useCallback(() => go(''), [go])
  const day = currentDay(state)

  const begin = (d: DayNo) => {
    if (state.session?.day !== d) { setState((s) => startDay(s, d, today)); track('day_started', { day: d, kind: planFor(d).kind }) }
    go('quiz', route === 'lesson')
  }
  const drive = () => {
    if (state.session?.day) { patch({ session: { ...state.session, leg: state.session.kind === 'study' ? state.leg : state.session.leg } }); go('quiz'); return }
    if (dayStatus(state, day, today) !== 'open') return
    if (openingLesson(state, today).length) go('lesson')
    else begin(day)
  }
  const startExam = () => { setState((s) => startTest(s, today)); track('exam_started'); go('quiz') }
  const finish = () => {
    const ses = state.session
    if (ses) {
      const { right, total } = sessionScore(ses)
      if (ses.day) track('day_finished', { day: ses.day, kind: ses.kind, right, total }); else track('exam_finished', { right, total })
    }
    setLast(ses)
    setState((s) => finishSession(s, today))
    go('result', true)
  }
  const leave = (where: string) => { track('left_early', { where }); home() }
  const logout = async (everywhere: boolean) => {
    if (!(await sendAll())) throw new ApiError(0, 'You are offline and some progress is not saved yet. Reconnect, then log out.')
    await api('logout', { everywhere })
    forgetDevice(user.id)
    onSignedOut('You are logged out.')
  }

  /* Links to a screen that has nothing to show go home. */
  const lost = (route === 'quiz' && !state.session) || (route === 'result' && !last)
  useEffect(() => { if (lost) go('', true) }, [lost, go])

  const pick = useMemo(() => (id: string) => pickQuestion(state, id, 'coach'), [state])
  const waiting = lessonQueue(state, today, true)
  const logAnswer = (q: string, ok: boolean, given: string, ms: number, where: string) => track('answer', { q, rule: q.replace(/-h?\d+$/, ''), ok, given, ms, where })

  const screen = () => {
    if (lost) return null
    const ses = state.session
    switch (route) {
      case 'quiz': return (
        <Quiz key={`${ses!.kind}${ses!.day ?? ''}`} session={ses!} reason={state.reason} shown={ses!.day ? pieces(state, ses!.day) : { shown: 0, of: 36 }}
          onStudied={() => { const card = studyCard(ses!); if (card) track('card_read', { rule: card.rule, day: ses!.day }); setState((s) => markStudied(s, today)) }}
          onAnswer={(ok, given, ms) => { logAnswer(ses!.items[ses!.idx], ok, given, ms, ses!.kind); setState((s) => answer(s, ok, today, given)) }}
          onRest={(done, left) => track('rest_stop', { done, left })} onNext={() => setState(advance)} onFinish={finish} onLeave={() => leave(ses!.kind)} />
      )
      case 'lesson': case 'fix': return (
        <Lesson key={`${route}${round}`} ids={route === 'fix' ? waiting : openingLesson(state, today)} concepts={state.concepts} pick={pick}
          onProve={(q, ok, given, ms) => { logAnswer(q, ok, given, ms, 'coaching'); setState((s) => record(s, q, ok, today, 'coach', given)) }} onMore={() => { setRound((n) => n + 1); window.scrollTo(0, 0) }} onLeave={() => leave('coaching')}
          done={route === 'lesson' && dayStatus(state, day, today) === 'open' ? { label: planFor(day).kind === 'test' ? `Start ${planFor(day).title.toLowerCase()}` : `Start day ${day}`, go: () => begin(day) } : { label: 'Back home', go: home }} />
      )
      case 'result': return <Result session={last!} waiting={waiting.length} onCoach={() => go('fix', true)} onHome={home} />
      case 'notebook': return <Notebook state={state} today={today} onFix={() => go('fix')} onHome={home} />
      case 'numbers': return <Numbers onHome={home} />
      case 'exam': return <Exam state={state} onStart={startExam} onResume={() => go('quiz')} onHome={home} />
      case 'activity': return <Activity before={sendAll} onHome={home} />
      default: return (
        <Home state={state} user={user} status={status} today={today} patch={patch} drive={drive} go={go} onLogout={logout} onDeleted={() => { forgetDevice(user.id); onSignedOut('Your account is deleted.') }}
          reset={() => { setState((s) => ({ ...freshState(), epoch: (s.epoch ?? 0) + 1 })); setLast(undefined); track('progress_reset') }} />
      )
    }
  }
  return <TrackContext.Provider value={track}>{screen()}</TrackContext.Provider>
}

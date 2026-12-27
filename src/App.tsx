import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { ApiError, TrackContext, api, forgetDevice, remember, remembered, settle, speakFor, useAccountState } from './lib/account'
import type { Account, SignedIn, Track } from './lib/account'
import type { Question } from './data'
import { CONCEPT, QUESTION } from './data'
import { answerDrill, dropDrill, endDrill, missedDrill, playable, testNumber } from './lib/bank'
import type { Drill as DrillState } from './lib/bank'
import { advance, alsoRead, answer, currentDay, dayNumber, dayStatus, finishSession, freshState, isTest, lessonQueue, markReviewed, markStudied, openingLesson, pickQuestion, pieces, planFor, record, sessionScore, startDay, startTest, studyCard } from './lib/engine'
import type { StopId, Session, State } from './lib/engine'
import { useRoute, useToday } from './lib/hooks'
import type { Route } from './lib/hooks'
import { factMark, useInstructor, useLiveFollow } from './lib/instructor'
import type { Pick } from './lib/instructor'
import { AnsweredContext } from './lib/signals'
import type { How } from './lib/signals'
import { setSound } from './lib/sound'
import { primeBank, useBank } from './lib/useBank'
import { pathOf, usePageView } from './lib/views'
import { Home } from './screens/Home'
import { Login } from './screens/Login'
import { Ask } from './ui/Ask'
import type { AskProps } from './ui/Ask'
import { Loading } from './ui/bits'
import { NotLoaded, Safe } from './ui/Safe'
import { SiteBar } from './ui/SiteBar'

type Preloadable<P extends object> = ((props: P) => ReactNode) & { preload: () => void }

/**
 * Lazy-loads a screen on demand, caching the resolved component so preloaded or repeat visits
 * render synchronously (avoiding Suspense flash, offline missing-chunk errors, and reveal timers).
 * On failure, keeps the rejected promise stable until Safe catches it, then clears it so retrying works.
 */
const screenOf = <P extends object>(load: () => Promise<ComponentType<P>>): Preloadable<P> => {
  let Loaded: ComponentType<P> | null = null
  let pending: Promise<ComponentType<P>> | null = null
  const start = () => {
    if (pending) return pending
    const p: Promise<ComponentType<P>> = load().then(
      (c) => { Loaded = c; if (pending === p) pending = null; return c },
      (e) => { throw new NotLoaded(String(e), () => { if (pending === p) pending = null }) },
    )
    pending = p
    return p
  }
  const View = (props: P) => {
    if (Loaded) return <Loaded {...props} />
    const Comp = use(start())
    return <Comp {...props} />
  }
  View.preload = () => {
    if (Loaded || pending || navigator.onLine === false) return
    void load().then((c) => { Loaded = c }, () => {})
  }
  return View
}

/* Home and Login stay in the entry chunk (Home is also Safe's offline fallback). Every other screen loads on demand. */
const Activity = screenOf(() => import('./screens/Activity').then((m) => m.Activity))
const Drill = screenOf(() => import('./screens/Drill').then((m) => m.Drill))
const Exam = screenOf(() => import('./screens/Exam').then((m) => m.Exam))
const Lesson = screenOf(() => import('./screens/Lesson').then((m) => m.Lesson))
const Notebook = screenOf(() => import('./screens/Notebook').then((m) => m.Notebook))
const Numbers = screenOf(() => import('./screens/Numbers').then((m) => m.Numbers))
const Quiz = screenOf(() => import('./screens/Quiz').then((m) => m.Quiz))
const Result = screenOf(() => import('./screens/Result').then((m) => m.Result))
const Rules = screenOf(() => import('./screens/Rules').then((m) => m.Rules))
const Settings = screenOf(() => import('./screens/Settings').then((m) => m.Settings))
const Topics = screenOf(() => import('./screens/Topics').then((m) => m.Topics))
const Drive = screenOf(() => import('./screens/Drive').then((m) => m.Drive))
const Dashboard = screenOf(() => import('./screens/Dashboard').then((m) => m.Dashboard))

/** Moves keyboard focus to the new screen's heading after route transitions, without disturbing screen-managed focus. */
const RouteFocus = ({ active }: { active: boolean }) => {
  useEffect(() => {
    if (!active || document.querySelector('dialog[open]')) return
    const main = document.querySelector('main')
    const focused = document.activeElement
    if (!main || (focused && focused !== document.body && main.contains(focused))) return
    const target = main.querySelector<HTMLElement>('h1') ?? main
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.tabIndex = -1
    target.focus({ preventScroll: true })
  }, [active])
  return null
}

const SITE = 'Permit Road Trip'
const TITLES: Record<Route, string> = {
  '': '', quiz: 'Quiz', lesson: 'Coaching', fix: 'Coaching', result: 'Your result', notebook: 'Mistakes notebook', numbers: 'Numbers to know', exam: 'Practice exam', activity: 'Your activity',
  topics: 'Topics and 20 tests', drill: 'Practice', drive: 'Your instructor', dashboard: 'Your progress', rules: 'Rule book',
}
/** In the middle of these the menu would only get in the way. They have their own way out. */
const BUSY: Route[] = ['quiz', 'lesson', 'fix', 'drill', 'drive', 'result']

/** Shows the login page until someone is signed in. */
export const App = () => {
  const [user, setUser] = useState<Account | null>(remembered)
  const [checking, setChecking] = useState(!user)
  const [note, setNote] = useState<string>()

  /* No name saved in this browser, but the login cookie may still be good. */
  useEffect(() => {
    if (!checking) return
    let live = true
    api<SignedIn>('me').then((r) => { if (live) { settle(r); speakFor(r.user.id); primeBank(r.bankVersion); setUser(r.user) } })
      .catch((e: ApiError) => { if (live && e.status !== 401) setNote(e.message) })
      .finally(() => { if (live) setChecking(false) })
    return () => { live = false }
  }, []) // eslint-disable-line

  const signedOut = useCallback((message?: string) => { remember(null); setNote(message); setUser(null) }, [])
  usePageView(checking || user ? undefined : '/login')

  if (checking) return <Loading className="checking" />
  if (!user) return <Login note={note} onIn={(a) => { history.replaceState(null, '', '#/'); setNote(undefined); setUser(a) }} />
  return <Trip key={user.id} user={user} onSignedOut={signedOut} />
}

const Trip = ({ user, onSignedOut }: { user: Account; onSignedOut: (message?: string) => void }) => {
  const expired = useCallback(() => onSignedOut('Your login has ended. Log in again, your progress is safe.'), [onSignedOut])
  const { state, setState, track: log, status, finish: sendAll, clearLog } = useAccountState(user, expired)
  const [route, go, part] = useRoute()
  const { bank, error: bankError, retry: retryBank } = useBank()
  const today = useToday()
  const ins = useInstructor(user, state, today, bank)
  const { core } = ins
  useLiveFollow(core, route === 'drive' || route === 'dashboard')
  /* A few entries in the activity log also tell the instructor something about the last answer. */
  const track = useCallback<Track>((type, data) => { if (type === 'replayed') core.noticed('replays'); else if (type === 'handbook_opened') core.noticed('handbook'); else if (type === 'card_read' || type === 'rule_opened') core.read(String(data?.rule)); log(type, data) }, [core, log])
  /* Preload likely next screens so transitions like Topics <-> Drill work offline and without Suspense delay. */
  useEffect(() => {
    if (route === 'topics') Drill.preload()
    else if (route === 'drill') Topics.preload()
    else if (route === 'quiz') Result.preload()
    else if (route === 'result') Lesson.preload()
    else if (route === 'lesson' || route === 'fix') Quiz.preload()
    else if (route === 'notebook') { Drill.preload(); Lesson.preload() }
    else if (route === 'drive') Dashboard.preload()
    else if (route === 'dashboard') Drive.preload()
  }, [route])
  /* Once things are quiet, fetch the instructor and study screens, so they open at once and also without a connection. */
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conn?.saveData) return
    let idleId = 0
    const prefetch = () => { Drive.preload(); Dashboard.preload(); Quiz.preload(); Lesson.preload(); Result.preload() }
    const t = setTimeout(() => {
      if ('requestIdleCallback' in window) idleId = requestIdleCallback(prefetch, { timeout: 2000 })
      else prefetch()
    }, 2500)
    return () => { clearTimeout(t); if (idleId && 'cancelIdleCallback' in window) cancelIdleCallback(idleId) }
  }, [])
  const [last, setLast] = useState<Session>()
  const [round, setRound] = useState(0)
  const [skipped, setSkipped] = useState<{ route: Route; ids: string[] }>({ route: '', ids: [] })
  useEffect(() => {
    if (route !== 'lesson' && route !== 'fix') setSkipped((prev) => (prev.ids.length ? { route: '', ids: [] } : prev))
  }, [route])
  const initialPlace = useRef(`${route}/${part}`)
  const moved = useRef(false)
  if (`${route}/${part}` !== initialPlace.current) moved.current = true

  useEffect(() => setSound(state.sound), [state.sound])
  const logged = useRef('')
  useEffect(() => { const name = route || 'home'; if (logged.current !== name) { logged.current = name; track('screen', { name }) } }, [route, track])

  const patch = useCallback((p: Partial<State>) => setState((s) => ({ ...s, ...p })), [setState])
  const home = useCallback(() => go(''), [go])
  /** Leaves something in progress. The new page takes its place in the history, so "back" does not open it again. */
  const exit = (r: Route = '') => go(r, true)
  const day = currentDay(state)

  const begin = (d: StopId) => {
    if (state.session?.day !== d) { setState((s) => startDay(s, d, today)); track('day_started', { day: d, kind: planFor(d).kind }) }
    go('quiz', route === 'lesson')
  }
  const drive = () => {
    if (state.session?.day) { patch({ session: { ...state.session, leg: isTest(state.session) ? state.session.leg : state.leg } }); go('quiz'); return }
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
  const leave = (where: string) => { track('left_early', { where }); exit() }
  const [settings, setSettings] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const logout = async (everywhere: boolean) => {
    const progress = await sendAll(), answers = await core.finish()
    if (progress === 'old') throw new ApiError(426, 'The app was updated since you opened this page. Reload it, then log out.')
    if (progress === 'offline' || !answers) throw new ApiError(0, 'You are offline and some progress is not saved yet. Reconnect, then log out.')
    await api('logout', { everywhere })
    forgetDevice(user.id)
    onSignedOut('You are logged out.')
  }
  /** The button at the top. It has no room to say why it did not work, so that gets a box. */
  const logoutNow = async () => {
    setLeaving(true)
    try { await logout(false) } catch (e) {
      setLeaving(false)
      const { status, message } = e as ApiError
      setAsk({ title: 'You are still logged in', text: message, main: status === 426 ? { label: 'Reload', go: () => location.reload() } : { label: 'Try again', go: () => void logoutNow() }, close: 'Not now' })
    }
  }

  /* Links to a screen that has nothing to show go home. */
  const lost = (route === 'quiz' && !state.session) || (route === 'result' && !last)
  useEffect(() => { if (lost) go('', true) }, [lost, go])
  /* Pausing the measuring pauses this too. Drill counts itself once it confirms a playable drill is open. */
  usePageView(lost || route === 'drill' || state.signals === 'off' ? undefined : pathOf(route, part, bank?.topics))

  const pick = useMemo(() => (id: string) => pickQuestion(state, id, 'coach'), [state])
  const waiting = useMemo(() => lessonQueue(state, today, true), [state, today])
  const logAnswer = (q: Question, ok: boolean, given: string, ms: number, where: string, how: How, pick?: Pick, card?: string[]) => {
    /* While measuring is paused, the time stays out of the log too. `signal` tells the server that this answer also comes as a signal. */
    track('answer', { q: q.id, rule: q.concept, ok, given, where, signal: true, ...(state.signals === 'off' ? {} : { ms }) })
    return core.answered({ q, ok, given, ms, where, how, pick, card })
  }

  /* Only one practice is open at a time. Starting or dropping one closes it, so with answers in it ask first. */
  const [ask, setAsk] = useState<Omit<AskProps, 'onClose'>>()
  useEffect(() => setAsk(undefined), [route, part])
  const open = bank && state.drill && playable(bank, state.drill) && state.drill.marks.length > 0 ? state.drill : undefined
  const name = open && (testNumber(open.key) ? open.name : `"${open.name}"`)
  const soFar = (done: number, of: number) => `You answered ${done} of ${of}.`
  const newDrill = (d: DrillState) => { track('drill_started', { name: d.name, count: d.items.length }); patch({ drill: { ...d, at: new Date().toISOString() } }); go('drill') }
  const startDrill = (d: DrillState) => {
    if (!open) newDrill(d)
    else setAsk({ title: `${name} is still open`, text: `${soFar(open.marks.length, open.items.length)} Starting something new closes it. Your answers still count.`, main: { label: `Go on with ${name}`, go: () => go('drill') }, other: { label: 'Start the new one', go: () => newDrill(d) }, close: 'Cancel' })
  }
  const closing = (what: string, done: number, of: number, close: () => void) => setAsk({ title: `Close ${what}?`, text: `${soFar(done, of)} Your answers still count.`, main: { label: 'Close it', go: close }, close: 'Keep it' })
  const closeDrill = () => { const close = () => setState(dropDrill); if (open) closing(name!, open.marks.length, open.items.length, close); else close() }
  const closeExam = () => {
    const { answers = {}, items = [] } = state.session ?? {}, done = Object.keys(answers).length
    /* While this is asked, another device can have opened a day of the plan. That stays. */
    const close = () => setState((s) => (s.session?.kind === 'exam' ? { ...s, session: undefined } : s))
    if (done) closing('the practice exam', done, items.length, close); else close()
  }

  const screen = () => {
    if (lost) return null
    const ses = state.session
    switch (route) {
      case 'quiz': return (
        <Quiz key={`${ses!.kind}${ses!.day ?? ''}`} session={ses!} reason={state.reason} shown={ses!.day ? pieces(state, ses!.day) : { shown: 0, of: 36 }}
          onStudied={() => { const card = studyCard(ses!); if (card) track('card_read', { rule: card.rule, day: ses!.day }); setState((s) => markStudied(s, today)) }}
          onReviewed={(rules, unsure) => { for (const rule of rules) track('card_read', { rule, day: ses!.day }); setState((s) => markReviewed(s, unsure, today)) }}
          onAnswer={(ok, given, ms, how) => { logAnswer(QUESTION.get(ses!.items[ses!.idx])!, ok, given, ms, ses!.kind, how, undefined, alsoRead(ses!)); setState((s) => answer(s, ok, today, given)) }}
          onRest={(done, left) => track('rest_stop', { done, left })} onNext={() => setState(advance)} onFinish={finish} onLeave={() => leave(ses!.kind)} />
      )
      case 'lesson': case 'fix': {
        const base = route === 'fix' ? waiting : openingLesson(state, today)
        const skip = skipped.route === route && skipped.ids.length ? new Set(skipped.ids) : null
        const ids = skip ? base.filter((id) => !skip.has(id)) : base
        return (
          <Lesson key={`${route}${round}`} ids={ids} concepts={state.concepts} pick={pick}
            onProve={(q, ok, given, ms, how) => { logAnswer(QUESTION.get(q)!, ok, given, ms, 'coaching', how); setState((s) => record(s, q, ok, today, 'coach', given)) }}
            onMore={(givenUpIds = []) => { if (givenUpIds.length) setSkipped((prev) => ({ route, ids: [...new Set([...(prev.route === route ? prev.ids : []), ...givenUpIds])] })); setRound((n) => n + 1); window.scrollTo(0, 0) }}
            onLeave={() => leave('coaching')}
            done={route === 'lesson' && dayStatus(state, day, today) === 'open' ? { label: planFor(day).kind === 'study' ? `Start day ${dayNumber(day)}` : `Start ${planFor(day).title.toLowerCase()}`, go: () => begin(day) } : { label: 'Back home', go: () => exit() }} />
        )
      }
      case 'result': return <Result session={last!} waiting={waiting.length} onCoach={() => go('fix', true)} onHome={home} />
      case 'notebook': return <Notebook state={state} today={today} bank={bank} bankError={bankError} onRetry={retryBank} onFix={() => go('fix')} onPractice={() => startDrill(missedDrill(bank!, state))} onHome={home} />
      case 'numbers': return <Numbers onHome={home} />
      case 'exam': return <Exam state={state} onStart={startExam} onResume={() => go('quiz')} onContinue={drive} onDrop={closeExam} onHome={home} />
      case 'activity': return <Activity before={sendAll} bank={bank} onClearLog={clearLog} onHome={home} />
      case 'drive': return (
        <Drive key={bank?.version} ins={ins} bank={bank} error={bankError} onRetry={() => { retryBank(); if (bank) void core.start(bank) }} state={state} onMet={() => patch({ met: true })} onStarted={() => track('drive_started')} onDashboard={() => exit('dashboard')}
          onAnswer={(pick, ok, given, ms, how) => {
            const step = logAnswer(pick.q, ok, given, ms, 'drive', how, pick)
            setState((s) => (pick.fact ? factMark(s, pick.fact, pick.q, ok, today) : record(s, pick.q.id, ok, today, s.concepts[pick.q.concept]?.needsLesson ? 'coach' : 'quiz', given)))
            return step
          }}
          onLeave={(score) => { if (score.total) track('drive_finished', score); exit() }} />
      )
      case 'dashboard': return (
        <Dashboard instructor={ins} bank={bank} bankError={bankError} onRetry={retryBank} state={state} today={today} onDrive={() => go('drive')} onHome={home}
          onPause={(off) => { patch({ signals: off ? 'off' : undefined, signalsAt: new Date().toISOString() }); track(off ? 'signals_off' : 'signals_on') }}
          onBeforeDownload={() => core.finish()}
          onErase={() => core.forget()} />
      )
      case 'topics': return (
        <Topics key={part} part={part} bank={bank} error={bankError} onRetry={retryBank} state={state} today={today}
          onStart={startDrill} onResume={() => go('drill')} onDrop={closeDrill} onHome={home} />
      )
      case 'rules': return <Rules part={part} state={state} user={user} go={go} onHome={home} />
      case 'drill': return (
        <Drill bank={bank} error={bankError} onRetry={retryBank} state={state} today={today} onStart={startDrill} onLeave={() => { track('left_early', { where: 'topics' }); exit('topics') }} onTopics={() => exit('topics')}
          onAnswer={(q, ok, given, ms, how) => { logAnswer(q, ok, given, ms, testNumber(state.drill!.key) ? 'site-test' : 'topics', how); setState((s) => answerDrill(bank!, s, ok, given, today)) }}
          onFinish={({ right, total }) => { track('drill_finished', { name: state.drill!.name, right, total }); setState((s) => endDrill(bank!, s, today)) }} />
      )
      default: return (
        <Home state={state} ins={ins} bank={bank} today={today} patch={patch} drive={drive} go={go} onDropExam={closeExam} onSettings={() => setSettings(true)} />
      )
    }
  }
  /* The title of the browser tab. In the rule book it names the rule. */
  const title = route === 'rules' ? CONCEPT.get(part)?.title ?? TITLES.rules : route === 'topics' ? bank?.topics.find((t) => t.id === part)?.name ?? TITLES.topics : TITLES[route]
  useEffect(() => { document.title = title ? `${title} | ${SITE}` : SITE }, [title])
  const set = (name: string, value: string, p: Partial<State> = {}) => { patch(p); track('setting_changed', { name, value }) }
  return (
    <TrackContext.Provider value={track}><AnsweredContext.Provider value={core.moveOn}>
      {!BUSY.includes(route) && <SiteBar route={route} username={user.username} sound={state.sound} leaving={leaving} onSound={() => set('sound', state.sound ? 'off' : 'on', { sound: !state.sound })} onTheme={(t) => set('theme', t)} onSettings={() => setSettings(true)} onLogout={() => void logoutNow()} />}
      <Safe key={`${route}/${part}`} onHome={() => exit()}><Suspense fallback={<Loading />}>{screen()}<RouteFocus active={moved.current} /></Suspense></Safe>
      {settings && (
        <Suspense fallback={null}>
          <Settings state={state} user={user} status={status} today={today} patch={patch} onLogout={logout} onDeleted={() => { forgetDevice(user.id); onSignedOut('Your account is deleted.') }} onActivity={() => go('activity')} onClose={() => setSettings(false)}
            reset={() => { setState((s) => ({ ...freshState(), epoch: (s.epoch ?? 0) + 1, met: s.met, signals: s.signals, signalsAt: s.signalsAt })); setLast(undefined); track('progress_reset') }} />
        </Suspense>
      )}
      {ask && <Ask {...ask} onClose={() => setAsk(undefined)} />}
    </AnsweredContext.Provider></TrackContext.Provider>
  )
}

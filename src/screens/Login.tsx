import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, api, clearGuest, guestProgress, settle, speakFor } from '../lib/account'
import type { Account, SignedIn } from '../lib/account'
import { warmBrainware } from '../lib/instructor'
import { primeBank } from '../lib/useBank'
import { CodeBox } from '../ui/bits'
import { useReadFirst } from '../ui/fresh'
import { Postcard, SideCar } from '../ui/Postcard'
import { ThemeButton } from '../ui/SiteBar'

type Mode = 'login' | 'signup' | 'recover'

const MODE_TITLE: Record<Mode, string> = { login: 'Log in', signup: 'Create account', recover: 'Reset password' }

export const Login = ({ note, onIn }: { note?: string; onIn: (a: Account) => void }) => {
  const [mode, setMode] = useState<Mode>('login')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const [guest] = useState(guestProgress)
  const [saveCode, setSaveCode] = useState<{ code: string; user: Account }>()
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { document.title = `${MODE_TITLE[mode]} | Permit Road Trip` }, [mode])
  /* Lazily preload the instructor chunk while the learner types, so it is ready as soon as login finishes. */
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conn?.saveData || navigator.onLine === false) return
    let idleId = 0
    const run = () => warmBrainware()
    const t = setTimeout(() => {
      if ('requestIdleCallback' in window) idleId = requestIdleCallback(run, { timeout: 1500 })
      else run()
    }, 150)
    return () => { clearTimeout(t); if (idleId && 'cancelIdleCallback' in window) cancelIdleCallback(idleId) }
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const f = new FormData(form.current!)
    const get = (k: string) => String(f.get(k) ?? '')
    const username = get('username').trim()
    const bring = !!guest && f.has('bring')
    setBusy(true); setError('')
    try {
      const r = await api<SignedIn>(mode, mode === 'recover' ? { username, code: get('code'), password: get('password') } : { username, password: get('password'), ...(mode === 'signup' && bring ? { state: guest } : {}) })
      settle(r, mode !== 'signup' && bring ? guest : null)
      if (bring) clearGuest()
      speakFor(r.user.id)
      primeBank(r.bankVersion)
      if (r.recoveryCode) setSaveCode({ code: r.recoveryCode, user: r.user }); else onIn(r.user)
    } catch (err) { setError((err as ApiError).message) } finally { setBusy(false) }
  }
  const turn = (m: Mode) => { setMode(m); setError(''); setShow(false) }
  const fresh = mode !== 'login'

  return (
    <main className="login">
      <div className="login-theme"><ThemeButton /></div>
      <section className="stage">
        <Postcard day={2} />
        <div className="gantry"><div className="guide-sign"><h1>Permit Road Trip</h1><p>Seven days to your California permit</p></div></div>
        <SideCar className="parked-car" />
        <svg className="toll" viewBox="0 0 260 150" aria-hidden="true">
          <rect x="196" y="34" width="46" height="112" rx="6" fill="#00694e" /><rect x="203" y="44" width="32" height="30" rx="3" fill="#bfe0ea" /><path d="M188 34h62l-8-14h-46Z" fill="#004d39" />
          <g className="arm"><rect x="14" y="84" width="184" height="13" rx="6.5" fill="#fff" />{[0, 1, 2, 3].map((i) => <path key={i} d={`M${28 + i * 42} 84h20l-8 13h-20Z`} fill="#c8321f" />)}</g>
          <circle cx="198" cy="90" r="11" fill="#17201d" />
        </svg>
      </section>
      <section className="console">
        {saveCode ? (
          <SaveCodeCard code={saveCode.code} onDone={() => onIn(saveCode.user)} />
        ) : (
          <form ref={form} className="start" onSubmit={submit} aria-busy={busy}>
            {note && !error && <p className="pep" role="status">{note}</p>}
            {mode === 'recover' ? <h2>Set a new password</h2> : (
              <div className="legs two" role="radiogroup" aria-label="Log in or create an account">
                {(['login', 'signup'] as const).map((m) => <label key={m}><input type="radio" name="mode" checked={mode === m} onChange={() => turn(m)} /><span><b>{m === 'login' ? 'Log in' : 'Create account'}</b></span></label>)}
              </div>
            )}
            <label className="entry">Username<input name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={30} /></label>
            {mode === 'recover' && <label className="entry">Recovery code<input name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={40} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" /></label>}
            <div className="entry"><label htmlFor="password">{mode === 'recover' ? 'New password' : 'Password'}</label>
              <span className="with-button"><input key={mode} id="password" name="password" type={show ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} required minLength={fresh ? 10 : undefined} maxLength={200} aria-describedby={fresh ? 'pw-help' : undefined} /><button type="button" className="quiet" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)}>{show ? 'Hide' : 'Show'}</button></span>
            </div>
            {fresh && <p id="pw-help" className="small">At least 10 characters. Three or four random words work well.</p>}
            {guest && mode !== 'recover' && <label className="switch"><input type="checkbox" name="bring" defaultChecked /><span>Keep the progress already on this device</span></label>}
            {error && <p className="alert" role="alert">{error}</p>}
            <div className="actions">
              <button type="submit" className="go big" disabled={busy}>{busy ? 'One moment' : mode === 'login' ? 'Log in' : mode === 'signup' ? 'Create account' : 'Save new password'}</button>
              {mode === 'login' && <button type="button" className="quiet" onClick={() => turn('recover')}>Forgot password</button>}
              {mode === 'recover' && <button type="button" className="quiet" onClick={() => turn('login')}>Back to log in</button>}
            </div>
            {mode === 'signup' && <p className="small">Your account keeps your progress and a log of what you do in the app, so your coaching can use it. You can download or delete it at any time.</p>}
          </form>
        )}
      </section>
    </main>
  )
}

const SaveCodeCard = ({ code, onDone }: { code: string; onDone: () => void }) => {
  const heading = useReadFirst()
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [])
  return (
    <div className="start code-card">
      <h2 ref={heading} tabIndex={-1}>Save your recovery code</h2>
      <p>There is no email on your account, so this code is the only way back in if you forget your password. You will not see it again.</p>
      <CodeBox code={code} />
      <button type="button" className="go big" onClick={onDone}>I saved it, let's drive</button>
    </div>
  )
}

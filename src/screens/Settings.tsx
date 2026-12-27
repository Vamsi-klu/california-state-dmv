import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, api, useTrack } from '../lib/account'
import type { Account, SyncStatus } from '../lib/account'
import type { State } from '../lib/engine'
import { setTheme, useTheme } from '../lib/theme'
import type { Theme } from '../lib/theme'
import { CodeBox } from '../ui/bits'

interface Props { state: State; user: Account; status: SyncStatus; today: string; patch: (p: Partial<State>) => void; reset: () => void; onLogout: (everywhere: boolean) => Promise<void>; onDeleted: () => void; onActivity: () => void; onClose: () => void }

const THEMES: [Theme, string][] = [['auto', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']]
const STATUS: Record<SyncStatus, string> = { saved: 'All progress is saved to your account.', saving: 'Saving.', offline: 'Offline. Your progress is on this device and will be saved when you reconnect.', failed: 'Not saved yet. Your progress is on this device, and the app tries again soon.', old: 'The app was updated since you opened this page. Reload it, and your progress is saved.' }

export const Settings = ({ state, user, status, today, patch, reset, onLogout, onDeleted, onActivity, onClose }: Props) => {
  const ref = useRef<HTMLDialogElement>(null)
  const track = useTrack()
  const { theme } = useTheme()
  const [panel, setPanel] = useState<'' | 'password' | 'code' | 'reset' | 'delete'>('')
  const [code, setCode] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  const change = (name: string, value: string, p: Partial<State>) => { patch(p); track('setting_changed', { name, value }) }
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(''); setMsg(''); try { await f() } catch (e) { setError((e as ApiError).message) } finally { setBusy(false) } }
  const submit = (e: FormEvent<HTMLFormElement>, f: (get: (k: string) => string) => Promise<void>) => { e.preventDefault(); const d = new FormData(e.currentTarget); void run(() => f((k) => String(d.get(k) ?? ''))) }
  const toggle = (p: typeof panel) => { setPanel((v) => (v === p ? '' : p)); setShowPw(false); setError(''); setMsg('') }

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }} aria-labelledby="settings-title">
      <div className="sheet">
        <h2 id="settings-title">Settings</h2>
        <div className="field">
          <p id="theme-label" className="label">Theme</p>
          <div className="legs light" role="radiogroup" aria-labelledby="theme-label">
            {THEMES.map(([t, name]) => <label key={t}><input type="radio" name="theme" checked={theme === t} onChange={() => { setTheme(t); track('setting_changed', { name: 'theme', value: name.toLowerCase() }) }} /><span><b>{name}</b></span></label>)}
          </div>
        </div>
        <div className="field">
          <label htmlFor="settings-test-date" className="label">Test date</label>
          <div className="date-row">
            <input id="settings-test-date" type="date" min={state.testDate && state.testDate < today ? undefined : today} value={state.testDate ?? ''} onChange={(e) => change('test date', e.target.value || 'none', { testDate: e.target.value || undefined })} />
            {state.testDate && <button type="button" className="quiet" onClick={() => change('test date', 'none', { testDate: undefined })}>Clear</button>}
          </div>
        </div>
        <label className="switch"><input type="checkbox" checked={state.driveAhead} onChange={(e) => change('drive ahead', e.target.checked ? 'on' : 'off', { driveAhead: e.target.checked })} /><span>Drive ahead<small>Open the next day without waiting for tomorrow.</small></span></label>
        <label className="switch"><input type="checkbox" checked={state.sound} onChange={(e) => change('sound', e.target.checked ? 'on' : 'off', { sound: e.target.checked })} /><span>Sound and vibration</span></label>

        <section className="field">
          <h3>Signed in as {user.username}</h3>
          <p role="status">{STATUS[status]}</p>
          {status === 'old' && <button type="button" className="quiet" onClick={() => location.reload()}>Reload</button>}
          {!panel && error && <p className="alert" role="alert">{error}</p>}
          {msg && <p role="status">{msg}</p>}
          <div className="stack">
            <button type="button" className="quiet" onClick={() => { ref.current?.close(); onActivity() }}>See your activity</button>
            <button type="button" className="quiet" aria-expanded={panel === 'password'} onClick={() => toggle('password')}>Change password</button>
            {panel === 'password' && (
              <form onSubmit={(e) => submit(e, async (get) => { await api('password', { current: get('current'), next: get('next') }); setPanel(''); setShowPw(false); setMsg('Password changed. Other devices were logged out.') })}>
                <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
                <label className="entry">Current password<input name="current" type={showPw ? 'text' : 'password'} autoComplete="current-password" required /></label>
                <div className="entry">
                  <label htmlFor="settings-new-password">New password</label>
                  <span className="with-button">
                    <input id="settings-new-password" name="next" type={showPw ? 'text' : 'password'} autoComplete="new-password" minLength={10} maxLength={200} required aria-describedby="settings-pw-help" />
                    <button type="button" className="quiet" aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw((v) => !v)}>{showPw ? 'Hide' : 'Show'}</button>
                  </span>
                </div>
                <p id="settings-pw-help" className="small">At least 10 characters. Three or four random words work well.</p>
                {error && <p className="alert" role="alert">{error}</p>}
                <button type="submit" className="go" disabled={busy}>Save new password</button>
              </form>
            )}
            <button type="button" className="quiet" aria-expanded={panel === 'code'} onClick={() => { setCode(''); toggle('code') }}>New recovery code</button>
            {panel === 'code' && (code ? <div><p>Save this now. Your old code no longer works.</p><CodeBox code={code} /></div> : (
              <form onSubmit={(e) => submit(e, async (get) => { setCode((await api<{ recoveryCode: string }>('code', { password: get('password') })).recoveryCode) })}>
                <label className="entry">Your password<input name="password" type="password" autoComplete="current-password" required /></label>
                {error && <p className="alert" role="alert">{error}</p>}
                <button type="submit" className="go" disabled={busy}>Make a new code</button>
              </form>
            ))}
            <button type="button" className="quiet" disabled={busy} onClick={() => { setPanel(''); void run(() => onLogout(false)) }}>Log out</button>
            <button type="button" className="quiet" disabled={busy} onClick={() => { setPanel(''); void run(() => onLogout(true)) }}>Log out on all devices</button>
            <button type="button" className="quiet" aria-expanded={panel === 'reset'} onClick={() => toggle('reset')}>Start over</button>
            {panel === 'reset' && <div><p>This clears your progress on every device. Your activity log stays.</p><button type="button" className="danger" onClick={() => { reset(); setPanel(''); setMsg('Everything is reset.') }}>Yes, clear all progress</button></div>}
            <button type="button" className="quiet" aria-expanded={panel === 'delete'} onClick={() => toggle('delete')}>Delete account</button>
            {panel === 'delete' && (
              <form onSubmit={(e) => submit(e, async (get) => { await api('delete', { password: get('password') }); onDeleted() })}>
                <p>This deletes your account, progress and activity log for good.</p>
                <label className="entry">Your password<input name="password" type="password" autoComplete="current-password" required /></label>
                {error && <p className="alert" role="alert">{error}</p>}
                <button type="submit" className="danger" disabled={busy}>Delete my account</button>
              </form>
            )}
          </div>
        </section>
        <div className="actions end"><button type="button" className="go" onClick={() => ref.current?.close()}>Done</button></div>
      </div>
    </dialog>
  )
}

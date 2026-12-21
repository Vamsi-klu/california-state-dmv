import { useEffect, useRef, useState } from 'react'
import { exportCode, importCode } from '../lib/engine'
import type { State } from '../lib/engine'

interface Props { state: State; today: string; patch: (p: Partial<State>) => void; replace: (s: State) => void; reset: () => void; onClose: () => void }

export const Settings = ({ state, today, patch, replace, reset, onClose }: Props) => {
  const ref = useRef<HTMLDialogElement>(null)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  const copy = async () => { try { await navigator.clipboard.writeText(exportCode(state)); setMsg('Copied. Paste it in Settings on your other device.') } catch { setCode(exportCode(state)); setMsg('Copy the code from the box.') } }
  const load = () => { const s = importCode(code); if (s) { replace(s); setCode(''); setMsg('Progress loaded.') } else setMsg('That code does not work. Copy the whole thing and try again.') }
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }} aria-labelledby="settings-title">
      <div className="sheet">
        <h2 id="settings-title">Settings</h2>
        <label className="field">Test date<input type="date" min={today} value={state.testDate ?? ''} onChange={(e) => patch({ testDate: e.target.value || undefined })} /></label>
        <label className="switch"><input type="checkbox" checked={state.driveAhead} onChange={(e) => patch({ driveAhead: e.target.checked })} /><span>Drive ahead<small>Open the next day's quiz without waiting for tomorrow.</small></span></label>
        <label className="switch"><input type="checkbox" checked={state.sound} onChange={(e) => patch({ sound: e.target.checked })} /><span>Sound and vibration</span></label>
        <div className="field">Move to another device
          <p>Progress is saved in this browser only. Copy a code here, then paste it there.</p>
          <div className="actions"><button type="button" className="quiet" onClick={copy}>Copy my code</button></div>
          <textarea rows={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste a code" aria-label="Progress code" />
          <button type="button" className="quiet" disabled={!code.trim()} onClick={load}>Load this code</button>
          {msg && <p role="status">{msg}</p>}
        </div>
        <div className="actions end">
          {sure ? <button type="button" className="danger" onClick={() => { reset(); setSure(false); setMsg('Everything is reset.') }}>Yes, delete all progress</button> : <button type="button" className="quiet" onClick={() => setSure(true)}>Start over</button>}
          <button type="button" className="go" onClick={() => ref.current?.close()}>Done</button>
        </div>
      </div>
    </dialog>
  )
}

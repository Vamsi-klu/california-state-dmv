import { useEffect, useRef } from 'react'

interface Choice { label: string; go: () => void }
export interface AskProps {
  title: string
  text: string
  main: Choice
  other?: Choice
  /** The button that changes nothing. Escape and a tap beside the box do the same. */
  close: string
  onClose: () => void
}

/** A short question before something is closed. The browser gives the focus back to where it was. */
export const Ask = ({ title, text, main, other, close, onClose }: AskProps) => {
  const ref = useRef<HTMLDialogElement>(null)
  /* The browser puts the focus on the main button. With large text that can scroll the title out of sight. */
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); d.scrollTop = 0 } }, [])
  const pick = (c?: Choice) => { ref.current?.close(); c?.go() }
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }} aria-labelledby="ask-title" aria-describedby="ask-text">
      <div className="sheet ask">
        <h2 id="ask-title">{title}</h2>
        <p id="ask-text">{text}</p>
        <div className="actions">
          <button type="button" className="go" onClick={() => pick(main)}>{main.label}</button>
          {other && <button type="button" className="quiet" onClick={() => pick(other)}>{other.label}</button>}
          <button type="button" className="quiet" onClick={() => pick()}>{close}</button>
        </div>
      </div>
    </dialog>
  )
}

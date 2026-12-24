import { Component, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Loading } from './bits'

/** The file of a screen did not arrive: the connection dropped, or a newer release no longer has it. */
export class NotLoaded extends Error {
  constructor(message: string, readonly reset?: () => void) { super(message) }
}

const LAST = 'trip:reloaded'
/**
 * Loads the page again by itself, which fixes an old tab after a new release. True when that is on its way.
 * At most once a minute, so it can never go round in circles, and only when the site answers. Without a connection the browser would show its own error page.
 */
const loadAgain = async (still: () => boolean): Promise<boolean> => {
  try {
    if (Date.now() - Number(sessionStorage.getItem(LAST) ?? 0) < 60_000) return false
    const { ok } = await fetch(location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (!ok || !still()) return false
    sessionStorage.setItem(LAST, String(Date.now()))
    location.reload()
    return true
  } catch { return false }
}

const Lost = ({ error, onHome }: { error: unknown; onHome: () => void }) => {
  const [trying, setTrying] = useState(() => error instanceof NotLoaded && navigator.onLine)
  useEffect(() => {
    if (!trying) return
    let live = true
    void loadAgain(() => live).then((coming) => { if (live && !coming) setTrying(false) })
    return () => { live = false }
  }, []) // eslint-disable-line
  if (trying) return <Loading />
  return (
    <main className="page">
      <h1>This page did not load</h1>
      <p role="alert">Check your connection, then reload. Your progress is saved.</p>
      <div className="actions"><button type="button" className="go" onClick={() => location.reload()}>Reload</button><button type="button" className="quiet" onClick={onHome}>Home</button></div>
    </main>
  )
}

interface Props { children: ReactNode; /** Goes to the home page. It needs no file of its own, so it works without a connection. */ onHome: () => void }
/** Catches a screen that crashed or did not load, so the page never goes empty. Give it a new key for every screen. */
export class Safe extends Component<Props, { lost?: { error: unknown } }> {
  state: { lost?: { error: unknown } } = {}
  static getDerivedStateFromError(error: unknown) { return { lost: { error } } }
  componentDidCatch(error: unknown) { if (error instanceof NotLoaded) error.reset?.() }
  render() {
    const { lost } = this.state
    return lost ? <Lost error={lost.error} onHome={() => { this.props.onHome(); this.setState({ lost: undefined }) }} /> : this.props.children
  }
}

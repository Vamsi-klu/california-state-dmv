import type { ReactNode } from 'react'
import { setTheme, useTheme } from '../lib/theme'
import type { Route } from '../lib/hooks'

/** The pages in the menu. */
const LINKS: [Route, string][] = [['rules', 'Rules'], ['topics', 'Topics'], ['exam', 'Exam'], ['notebook', 'Mistakes'], ['dashboard', 'Progress']]

const Icon = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>

/** Switches between light and dark. Settings also has "Same as device". */
export const ThemeButton = ({ onChange }: { onChange?: (t: 'light' | 'dark') => void }) => {
  const { look } = useTheme(), other = look === 'dark' ? 'light' : 'dark', label = `Switch to the ${other} theme`
  return (
    <button type="button" className="icon" aria-label={label} title={label} onClick={() => { setTheme(other); onChange?.(other) }}>
      <Icon>{look === 'dark'
        ? <><circle cx="12" cy="12" r="4.4" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" /></>
        : <path d="M20 14.2A8.4 8.4 0 0 1 9.8 4 8.4 8.4 0 1 0 20 14.2Z" />}</Icon>
    </button>
  )
}

interface Props {
  route: Route
  username: string
  sound: boolean
  onSound: () => void
  onTheme: (t: 'light' | 'dark') => void
  onSettings: () => void
  onLogout: () => void
  /** Logging out first sends what is not saved yet, which can take a moment. */
  leaving: boolean
}

/** The top of every page, except in the middle of a quiz, where "Leave" is the only way out. */
export const SiteBar = ({ route, username, sound, onSound, onTheme, onSettings, onLogout, leaving }: Props) => (
  <header className="site-bar">
    <button type="button" className="skip-link" onClick={() => { const m = document.querySelector('main'); if (m) { m.tabIndex = -1; m.focus() } }}>Skip the menu</button>
    <a className="brand" href="#/" aria-label="Permit Road Trip, home page">Permit Road Trip</a>
    <nav aria-label="Pages">
      {LINKS.map(([to, name]) => <a key={to} href={`#/${to}`} aria-current={route === to ? 'page' : undefined}>{name}</a>)}
    </nav>
    <div className="tools">
      <button type="button" className="icon sound" aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Sound off'} title={sound ? 'Sound on' : 'Sound off'} onClick={onSound}>
        <Icon><path d="M4 9.5v5h3.6L12 18.6V5.4L7.6 9.5Z" />{sound ? <path d="M15.6 9.2a4 4 0 0 1 0 5.6M18.2 6.6a7.6 7.6 0 0 1 0 10.8" /> : <path d="m16 9.6 4.8 4.8M20.8 9.6 16 14.4" />}</Icon>
      </button>
      <ThemeButton onChange={onTheme} />
      <button type="button" className="icon" aria-label="Settings" title="Settings" onClick={onSettings}>
        <Icon><path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9" /><circle cx="15.2" cy="7" r="2.3" /><circle cx="8.7" cy="17" r="2.3" /></Icon>
      </button>
      <button type="button" className="log-out" disabled={leaving} title={`Signed in as ${username}`} onClick={onLogout}>{leaving ? 'Logging out' : 'Log out'}</button>
    </div>
  </header>
)

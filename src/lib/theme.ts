import { useSyncExternalStore } from 'react'

export type Theme = 'auto' | 'light' | 'dark'
/* It belongs to the device and not to the account, so it also works on the login page. */
const KEY = 'trip:theme'
const night = () => matchMedia('(prefers-color-scheme: dark)')
const read = (): Theme => { try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'auto' } catch { return 'auto' } }

let chosen: Theme | undefined
const heard = new Set<() => void>()
const theme = (): Theme => (chosen ??= read())
const look = (): 'light' | 'dark' => { const t = theme(); return t === 'auto' ? (night().matches ? 'dark' : 'light') : t }
const META_COLOR = { light: '#004d39', dark: '#0b2a22' } as const
/** public/theme.js does the same before the first paint. */
const show = () => {
  const current = look()
  document.documentElement.dataset.theme = current
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) meta.content = META_COLOR[current]
  heard.forEach((f) => f())
}

export const setTheme = (t: Theme) => {
  chosen = t
  try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t) } catch { /* storage is off: it lasts until the page closes */ }
  show()
}

/** Follows the device while the theme is on auto, and a change made in another tab. */
export const watchTheme = () => {
  show()
  night().addEventListener('change', show)
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { chosen = read(); show() } })
}

const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f) } }
/** What was chosen, and what that looks like right now. */
export const useTheme = (): { theme: Theme; look: 'light' | 'dark' } => ({ theme: useSyncExternalStore(listen, theme, () => 'auto'), look: useSyncExternalStore(listen, look, () => 'light') })

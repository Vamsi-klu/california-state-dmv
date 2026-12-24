import { useCallback, useEffect, useState } from 'react'
import { localDate } from './engine'

export type Route = '' | 'quiz' | 'lesson' | 'fix' | 'result' | 'notebook' | 'numbers' | 'exam' | 'activity' | 'topics' | 'drill' | 'drive' | 'dashboard' | 'rules'
const ROUTES: Route[] = ['', 'quiz', 'lesson', 'fix', 'result', 'notebook', 'numbers', 'exam', 'activity', 'topics', 'drill', 'drive', 'dashboard', 'rules']
interface Place { route: Route; /** "park" in #/topics/park. */ part: string }
const read = (): Place => {
  const [r, part = ''] = location.hash.replace(/^#\/?/, '').split('/') as [Route, string?]
  return ROUTES.includes(r) ? { route: r, part } : { route: '', part: '' }
}

const top = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })

export type Go = (r: Route, replace?: boolean, part?: string) => void
/** Hash routes, so the phone's back button leaves a quiz and not the whole app. */
export const useRoute = (): [Route, Go, string] => {
  const [{ route, part }, set] = useState<Place>(read)
  useEffect(() => {
    const f = () => { set(read()); top() }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const go = useCallback<Go>((r, replace = false, part = '') => {
    const to = part ? `/${r}/${part}` : `/${r}`
    if (replace) { history.replaceState(null, '', `#${to}`); set({ route: r, part }); top() } else location.hash = to
  }, [])
  return [route, go, part]
}

/** Today's date, refreshed when the app comes back to the front and at midnight. */
export const useToday = (): string => {
  const [today, set] = useState(localDate)
  useEffect(() => {
    const f = () => set(localDate())
    const id = setInterval(f, 30_000)
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', f) }
  }, [])
  return today
}

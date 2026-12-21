import { useEffect, useState } from 'react'
import { localDate } from './engine'

export type Route = '' | 'quiz' | 'lesson' | 'fix' | 'result' | 'notebook' | 'numbers' | 'exam' | 'activity'
const ROUTES: Route[] = ['', 'quiz', 'lesson', 'fix', 'result', 'notebook', 'numbers', 'exam', 'activity']
const read = (): Route => {
  const r = location.hash.replace(/^#\/?/, '') as Route
  return ROUTES.includes(r) ? r : ''
}

/** Hash routes, so the phone's back button leaves a quiz and not the whole app. */
export const useRoute = (): [Route, (r: Route, replace?: boolean) => void] => {
  const [route, set] = useState<Route>(read)
  useEffect(() => {
    const f = () => { set(read()); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const go = (r: Route, replace = false) => {
    if (replace) { history.replaceState(null, '', `#/${r}`); set(r); window.scrollTo(0, 0) } else location.hash = `/${r}`
  }
  return [route, go]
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

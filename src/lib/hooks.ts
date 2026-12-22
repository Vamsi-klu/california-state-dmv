import { useEffect, useState } from 'react'
import { localDate } from './engine'

export type Route = '' | 'quiz' | 'lesson' | 'fix' | 'result' | 'notebook' | 'numbers' | 'exam' | 'activity' | 'topics' | 'drill' | 'drive' | 'dashboard'
const ROUTES: Route[] = ['', 'quiz', 'lesson', 'fix', 'result', 'notebook', 'numbers', 'exam', 'activity', 'topics', 'drill', 'drive', 'dashboard']
interface Place { route: Route; /** "parking" in #/topics/parking. */ part: string }
const read = (): Place => {
  const [r, part = ''] = location.hash.replace(/^#\/?/, '').split('/') as [Route, string?]
  return ROUTES.includes(r) ? { route: r, part } : { route: '', part: '' }
}

/** Hash routes, so the phone's back button leaves a quiz and not the whole app. */
export const useRoute = (): [Route, (r: Route, replace?: boolean) => void, string] => {
  const [{ route, part }, set] = useState<Place>(read)
  useEffect(() => {
    const f = () => { set(read()); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const go = (r: Route, replace = false) => {
    if (replace) { history.replaceState(null, '', `#/${r}`); set({ route: r, part: '' }); window.scrollTo(0, 0) } else location.hash = `/${r}`
  }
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

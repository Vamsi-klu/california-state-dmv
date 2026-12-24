import { useEffect } from 'react'
import type { Route } from './hooks'

/*
 * Page views for Vercel Web Analytics. Its script only looks at the address before the "#", and here every page comes after it,
 * so the app reports each page itself.
 */

let analytics: Promise<typeof import('@vercel/analytics')> | undefined
let queue = Promise.resolve()

/** What a page is counted as, such as /topics/park. Undefined while a topic cannot be checked yet, because anyone can type anything there. */
export const pathOf = (route: Route, part: string, topics?: { id: string }[]): string | undefined => {
  if (route !== 'topics' || !part) return `/${route}`
  return topics && (topics.some((t) => t.id === part) ? `/topics/${part}` : '/topics')
}

/** Only the page's name goes out. Links from other sites can bring tracking numbers after a "?". */
export const nameOnly = <E extends { url: string }>(e: E): E => ({ ...e, url: e.url.replace(/[?#].*$/, '') })

/** Counts a view each time the path changes. Without a path nothing is counted. */
export const usePageView = (path?: string) => {
  useEffect(() => {
    if (!import.meta.env.PROD || !path) return
    /* A drill with nothing to show has already sent the visitor on to the topics. */
    if (path === '/drill' && !/^#\/?drill/.test(location.hash)) return
    const route = path.replace(/^\/topics\/.+/, '/topics/[topic]')
    analytics ??= import('@vercel/analytics')
    queue = queue.then(() => analytics!).then(({ inject, pageview }) => {
      /* Does nothing after the first time. */
      inject({ mode: 'production', disableAutoTrack: true, beforeSend: nameOnly })
      pageview({ path, route })
    }).catch(() => {})
  }, [path])
}

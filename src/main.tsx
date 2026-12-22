import '@fontsource-variable/overpass'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchTheme } from './lib/theme'
import './styles.css'
import { Safe } from './ui/Safe'

watchTheme()
const root = createRoot(document.getElementById('root')!)
if (import.meta.env.DEV && location.hash === '#/gallery') {
  void import('./dev/Gallery').then(({ Gallery }) => root.render(<Gallery />))
} else if (import.meta.env.DEV && location.hash === '#/dashboard-demo') {
  void import('./dev/DashboardDemo').then(({ DashboardDemo }) => root.render(<DashboardDemo />))
} else root.render(<StrictMode><Safe onHome={() => history.replaceState(null, '', '#/')}><App /></Safe></StrictMode>)

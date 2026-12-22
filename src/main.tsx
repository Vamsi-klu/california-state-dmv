import '@fontsource-variable/overpass'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import { App } from './App'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
if (import.meta.env.DEV && location.hash === '#/gallery') {
  void import('./dev/Gallery').then(({ Gallery }) => root.render(<><Gallery /><Analytics /></>))
} else root.render(<StrictMode><App /><Analytics /></StrictMode>)

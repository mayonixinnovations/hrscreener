import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './interviewer.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Keeps a copy of the app, so the interviewer can reload it when the campus internet is down.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const files = [...document.querySelectorAll('script[src^="/"], link[rel="stylesheet"]')].map((x) => x.src || x.href)
  navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then((r) => r.active?.postMessage(['/', '/logo.png', ...files])).catch(() => {})
}

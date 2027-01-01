import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { localeReady } from './i18n'
import './index.css'

// Global error handlers — catch async errors that escape React ErrorBoundary
window.addEventListener('unhandledrejection', (e) => {
  console.warn('[Office] Unhandled promise rejection:', e.reason)
})

window.addEventListener('error', (e) => {
  // Only log non-script errors (script errors are already in console)
  if (e.error && !e.filename) {
    console.warn('[Office] Uncaught error:', e.error)
  }
})

// A saved Pixel style is kept but not loaded: the settings no longer offer the choice, both styles draw
// the same body, and its 56 images would be downloaded for nothing (docs/specs/settings-panel.md, Left out).

localeReady.then(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
})

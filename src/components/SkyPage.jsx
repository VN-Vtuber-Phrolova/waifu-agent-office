import React from 'react'
import { useOfficeStore } from '../systems/store'
import { skyClock, skyVars } from '../systems/sky.js'

// Page background. Only this element follows the clock; `children` keeps its identity, so the app
// below is not rendered again. Lighting off keeps the daytime colors from index.css.
export default function SkyPage({ className, children }) {
  const clock = useOfficeStore(skyClock)
  const lightingEnabled = useOfficeStore((s) => s.lightingEnabled)
  return <div className={`sky-page ${className}`} style={lightingEnabled ? skyVars(clock) : undefined}>{children}</div>
}

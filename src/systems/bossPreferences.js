// The Boss is the user's own character, never an agent: its preferences stay out of the agent
// store (ADR-014). Built like cozyPreferences.js.
const STORAGE_KEY = 'avo.boss'
export const BOSS_LOOKS = Object.freeze(['navy', 'plum', 'green'])
export const BOSS_NAME_MAX = 24
const DEFAULTS = Object.freeze({ enabled: false, name: '', look: BOSS_LOOKS[0] })

// Plain text on one line: control characters become spaces, and length counts whole characters.
export function cleanBossName(value) {
  if (typeof value !== 'string') return ''
  const line = value.replace(/\p{Cc}+/gu, ' ').trim()
  return Array.from(line).slice(0, BOSS_NAME_MAX).join('').trim()
}

function clean(value) {
  return Object.freeze({
    enabled: value?.enabled === true,
    name: cleanBossName(value?.name),
    look: BOSS_LOOKS.includes(value?.look) ? value.look : DEFAULTS.look,
  })
}

export function createBossPreferences(storage, warn = console.warn) {
  let current = DEFAULTS
  let warned = false
  const listeners = new Set()
  const storageUnavailable = () => {
    if (warned) return
    warned = true
    warn('[Office] Boss mode settings are available for this session only.')
  }
  let saved = null
  try { saved = storage?.getItem(STORAGE_KEY) } catch { storageUnavailable() }
  if (saved) {
    try { current = clean(JSON.parse(saved)) } catch { warn('[Office] Boss mode settings were unreadable; using the defaults.') }
  }
  return {
    getSnapshot: () => current,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    update(patch) {
      const next = clean({ ...current, ...patch })
      if (next.enabled === current.enabled && next.name === current.name && next.look === current.look) return
      current = next
      try { storage?.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { storageUnavailable() }
      listeners.forEach((listener) => listener())
    },
  }
}

let storage
try { storage = typeof window === 'undefined' ? undefined : window.localStorage } catch {
  console.warn('[Office] Boss mode storage access denied; using this session only.')
}
const preferences = createBossPreferences(storage)
export const getBossPreferences = preferences.getSnapshot
export const subscribeBossPreferences = preferences.subscribe
export const updateBossPreferences = preferences.update
export const isBossModeOn = () => preferences.getSnapshot().enabled

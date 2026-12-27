import { useSyncExternalStore } from 'react'
import { getBossPreferences, subscribeBossPreferences } from '../systems/bossPreferences.js'

export function useBossPreferences() {
  return useSyncExternalStore(subscribeBossPreferences, getBossPreferences, getBossPreferences)
}

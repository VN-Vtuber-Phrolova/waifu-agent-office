// Lightweight i18n, no dependencies.
// S1: randomBubble + eventBubble route through rng() for seedable tests (AC-C1 / AC-S1a).
// Usage: import { t, locale, setLocale } from './i18n'
//   t('behaviorLabels.typing')  → "Typing" or "Đang gõ"
//   t('bubbles.typing')         → ["hmm...", ...] (array)
//   locale()                    → "en" | "vi" | "zh-TW", the language on screen
//   languagePreference()        → the same codes, or "auto"

import { useEffect, useState, useSyncExternalStore } from 'react'
import en from './locales/en.json'
import { loadMessages, messagesFor } from './locales/index.js'
import LANGUAGES from './utils/languages.json'
import { rng } from './systems/rng.js'
import { safeGet, safeRemove, safeSet } from './utils/safeStorage.js'

export const AUTO = 'auto'
const STORAGE_KEY = 'office-lang' // absent means Automatic
const isLanguage = (code) => LANGUAGES.some((language) => language.code === code)

// The first language the browser asks for that the settings offer, for example vi-VN → vi.
function automaticLanguage() {
  if (typeof window === 'undefined') return 'en' // Node has a navigator too, with the language of the machine
  const wanted = navigator.languages ?? [navigator.language]
  for (const tag of wanted.map(String)) {
    const match = LANGUAGES.find(({ code, offered }) => offered && (code === tag || code === tag.split('-')[0].toLowerCase()))
    if (match) return match.code
  }
  return 'en'
}

// ?lang= > saved choice > Automatic
function initialPreference() {
  if (typeof window === 'undefined') return AUTO
  const choices = [new URLSearchParams(window.location.search).get('lang'), safeGet(STORAGE_KEY)]
  return choices.find(isLanguage) ?? AUTO
}

const resolve = (preference) => (preference === AUTO ? automaticLanguage() : preference)

let preference = initialPreference()
let shownPreference = preference // what to go back to when a language cannot be loaded
let currentLang = 'en'
let currentLocale = en
let listeners = []
let request = 0
// A language that is not offered stays in the list for whoever had already chosen it, also under ?lang=.
const kept = new Set([preference, safeGet(STORAGE_KEY)])

const notify = () => listeners.forEach((fn) => fn(currentLang))

// Shows a language once its text is there. Returns false when a newer choice replaced this one.
async function show(code) {
  const mine = ++request
  let messages = messagesFor(code)
  try {
    messages ??= await loadMessages(code)
  } catch (err) {
    if (mine === request) throw err
  }
  if (mine !== request) return false
  currentLang = code
  currentLocale = messages
  if (typeof document !== 'undefined') document.documentElement.lang = code
  notify()
  return true
}

// Resolves when the first language is ready. The page renders after it, so no other language flashes by.
export const localeReady = show(resolve(preference))
  .catch((err) => console.warn('[Office] Language file did not load, using English:', err))

export function locale() { return currentLang }
export function languagePreference() { return preference }
export function languageChoices() {
  return LANGUAGES.filter(({ code, offered }) => offered || kept.has(code))
}

// The language after the current one, for the L key. Automatic is only in the settings.
export function nextLanguage() {
  const codes = languageChoices().map(({ code }) => code)
  return codes[(codes.indexOf(currentLang) + 1) % codes.length]
}

// Takes a language code or AUTO. The old language stays when the new one cannot be loaded.
export async function setLocale(choice) {
  if (choice !== AUTO && !isLanguage(choice)) return
  preference = choice
  kept.add(choice)
  notify()
  const lang = resolve(choice)
  try {
    if (!await show(lang)) return
  } catch (err) {
    console.warn('[Office] Language file did not load:', err)
    preference = shownPreference
    notify()
    return
  }
  shownPreference = choice
  if (typeof window === 'undefined') return
  if (choice === AUTO) safeRemove(STORAGE_KEY)
  else safeSet(STORAGE_KEY, choice)
  // Persist to ~/.claude/office-lang so hooks can read it
  if (import.meta.env.MODE !== 'desktop') fetch('/api/lang', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: lang }).catch((err) => console.warn('[Office] Failed to persist language preference:', err))
}

export function onLocaleChange(fn) {
  listeners.push(fn)
  return () => { listeners = listeners.filter(f => f !== fn) }
}

// React hook: re-renders component when locale changes
export function useLocale() {
  const [lang, setLang] = useState(currentLang)
  useEffect(() => onLocaleChange(setLang), [])
  return lang
}

// React hook: the choice in the settings. It can change while the language on screen does not.
export const useLanguagePreference = () => useSyncExternalStore(onLocaleChange, languagePreference, languagePreference)

// Get a nested value by dot path: t('bubbles.typing') → array
export function t(path, fallback) {
  const keys = path.split('.')
  let val = currentLocale
  for (const k of keys) {
    if (val == null) break
    val = val[k]
  }
  if (val != null) return val
  // Fallback to English
  val = en
  for (const k of keys) {
    if (val == null) break
    val = val[k]
  }
  return val ?? fallback ?? path
}

// Convenience: get behavior label for the status bar
export function behaviorLabel(behaviorId) {
  return t(`behaviorLabels.${behaviorId}`, behaviorId)
}

// ─── Custom name resolver (set by store to avoid circular dep) ───
let _nameResolver = null
export function setNameResolver(fn) { _nameResolver = fn }

// Convenience: get character name (custom profile overrides i18n)
export function charName(charId) {
  if (typeof charId !== 'string' || !charId) return String(charId ?? '?')  // AVO-182: guard null/non-string (charId.includes below would throw)
  if (_nameResolver) {
    const custom = _nameResolver(charId)
    if (custom) return custom
  }
  // Strip session prefix: "feat-x~dev" → look up "dev", return "開發者"
  const baseRole = charId.includes('~') ? charId.split('~').pop() : charId
  return t(`characters.${baseRole}.name`, baseRole)
}

// Convenience: get event display name
export function eventName(eventId) {
  return t(`events.${eventId}.name`, eventId)
}

// Convenience: get a random bubble from a pool
// S1: uses rng() so tests can seed this path (AC-C1).
export function randomBubble(poolKey) {
  const pool = t(`bubbles.${poolKey}`)
  if (Array.isArray(pool) && pool.length > 0) {
    return pool[Math.floor(rng() * pool.length)]
  }
  return null
}

// Convenience: get event-specific bubble
// S1: uses rng() so tests can seed this path.
export function eventBubble(key) {
  const val = t(`eventBubbles.${key}`)
  if (Array.isArray(val)) {
    return val[Math.floor(rng() * val.length)]
  }
  return typeof val === 'string' ? val : null
}

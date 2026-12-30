// Text of each language. English is built in, because it is the fallback for a missing string.
// Every other language is a separate file that is fetched when it is needed (ADR-016).
import en from './en.json'

const urls = import.meta.glob(['./*.json', '!./en.json', '!./_*.json'], { eager: true, query: '?url', import: 'default' })
const loaded = { en }

// The text of a language, or undefined while it is not loaded.
export const messagesFor = (code) => loaded[code]

export async function loadMessages(code) {
  if (!loaded[code]) {
    const response = await fetch(urls[`./${code}.json`])
    if (!response.ok) throw new Error(`Language file ${code}: HTTP ${response.status}`)
    loaded[code] = await response.json()
  }
  return loaded[code]
}

import fs from 'node:fs'
import { vi } from 'vitest'

// Stubs fetch. A language URL returns its file in src/locales. Texts posted to /api/lang are returned as a list.
// `before(code)` runs before a language file is answered: a promise delays it, and an error is a network failure.
export function stubLocaleFetch(before = () => {}) {
  const posted = []
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    if (url === '/api/lang') {
      posted.push(options.body)
      return new Response('{}')
    }
    const code = /([\w-]+)\.json/.exec(url)?.[1]
    if (!code) return new Response('', { status: 404 })
    await before(code)
    return new Response(fs.readFileSync(new URL(`../../src/locales/${code}.json`, import.meta.url)))
  }))
  return posted
}

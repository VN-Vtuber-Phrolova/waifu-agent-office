// spec_ref: docs/specs/language-setting.md AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC9, AC11
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { stubLocaleFetch } from './helpers/localeFetch.js'

let posted
let stored
let root

// Starts the app's language module as a browser with these languages and this storage would.
async function start({ languages = ['en-US'], saved, search = '', storage, before } = {}) {
  vi.resetModules()
  stored = new Map(saved ? [['office-lang', saved]] : [])
  root = { lang: '' }
  vi.stubGlobal('navigator', { languages, language: languages[0] })
  vi.stubGlobal('document', { documentElement: root, getElementById: () => null })
  vi.stubGlobal('window', {
    location: { search }, addEventListener() {}, removeEventListener() {},
    localStorage: storage ?? {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
  })
  posted = stubLocaleFetch(before)
  const i18n = await import('../src/i18n.js')
  await i18n.localeReady
  return i18n
}
const shown = (i18n) => [i18n.locale(), root.lang, i18n.t('settings.language')]
const codes = (i18n) => i18n.languageChoices().map(({ code }) => code)
const gate = () => {
  let open, fail
  const opened = new Promise((resolve, reject) => { open = resolve; fail = reject })
  return { opened, open, fail }
}

const VI = ['vi', 'vi', 'Ngôn ngữ']
const EN = ['en', 'en', 'Language']
const ZH = ['zh-TW', 'zh-TW', '語言']

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the first language', () => {
  it.each([
    ['vi-VN', ['vi-VN'], VI],
    ['the first offered one of several', ['fr-FR', 'vi-VN', 'en-US'], VI],
    ['an unknown language', ['fr-FR'], EN],
    ['Traditional Chinese, which is not offered', ['zh-TW'], EN],
    ['no language at all', [], EN],
  ])('Automatic with %s', async (_name, languages, expected) => {
    const i18n = await start({ languages })
    expect(i18n.languagePreference()).toBe('auto')
    expect(shown(i18n)).toEqual(expected)
    expect(codes(i18n)).toEqual(['vi', 'en'])
    expect(posted).toEqual([]) // only a choice is written for the hooks
  })
  it('keeps a saved English in a Vietnamese browser', async () => {
    const i18n = await start({ languages: ['vi-VN'], saved: 'en' })
    expect(i18n.languagePreference()).toBe('en')
    expect(shown(i18n)).toEqual(EN)
  })
  it('keeps a saved Traditional Chinese, and lists it even after another choice', async () => {
    const i18n = await start({ saved: 'zh-TW' })
    expect(shown(i18n)).toEqual(ZH)
    expect(codes(i18n)).toEqual(['vi', 'en', 'zh-TW'])
    await i18n.setLocale('en')
    expect(codes(i18n)).toEqual(['vi', 'en', 'zh-TW'])
  })
  it('?lang= wins over the saved language, which stays listed', async () => {
    const i18n = await start({ saved: 'zh-TW', search: '?lang=vi' })
    expect(shown(i18n)).toEqual(VI)
    expect(codes(i18n)).toEqual(['vi', 'en', 'zh-TW'])
  })
  it('ignores a saved value that is not a language', async () => {
    expect((await start({ saved: 'constructor' })).languagePreference()).toBe('auto')
  })
})

describe('a choice', () => {
  it('changes the text and <html lang>, is saved, and is posted for the hooks', async () => {
    const i18n = await start()
    await i18n.setLocale('vi')
    expect(shown(i18n)).toEqual(VI)
    expect(stored.get('office-lang')).toBe('vi')
    expect(posted).toEqual(['vi'])
  })
  it('Automatic removes the saved language and posts the one it resolves to', async () => {
    const i18n = await start({ languages: ['vi-VN'], saved: 'en' })
    await i18n.setLocale('auto')
    expect(i18n.languagePreference()).toBe('auto')
    expect(shown(i18n)).toEqual(VI)
    expect(stored.has('office-lang')).toBe(false)
    expect(posted).toEqual(['vi'])
  })
  it('from Automatic to English is told to the setting while the text is already English', async () => {
    const i18n = await start()
    const seen = []
    i18n.onLocaleChange(() => seen.push(i18n.languagePreference()))
    await i18n.setLocale('en')
    expect(new Set(seen)).toEqual(new Set(['en']))
    expect(stored.get('office-lang')).toBe('en')
  })
  it('lasts for the session when storage throws', async () => {
    const denied = () => { throw new DOMException('denied', 'SecurityError') }
    const i18n = await start({ storage: { getItem: denied, setItem: denied, removeItem: denied } })
    await i18n.setLocale('vi')
    expect(shown(i18n)).toEqual(VI)
    await i18n.setLocale('auto')
    expect(shown(i18n)).toEqual(EN)
  })
  it('ignores a value that is not a language', async () => {
    const i18n = await start()
    await i18n.setLocale('fr')
    expect(i18n.languagePreference()).toBe('auto')
    expect(posted).toEqual([])
  })
})

describe('language files that are slow or fail', () => {
  it('the last of two quick choices wins, although its file came first', async () => {
    const slow = gate()
    const i18n = await start({ saved: 'zh-TW', languages: ['en'], before: (code) => (code === 'vi' ? slow.opened : undefined) })
    const first = i18n.setLocale('vi')
    await i18n.setLocale('en')
    slow.open()
    await first
    expect(i18n.languagePreference()).toBe('en')
    expect(shown(i18n)).toEqual(EN)
    expect(stored.get('office-lang')).toBe('en')
    expect(posted).toEqual(['en'])
  })
  it('a failed file keeps the shown language and the old choice', async () => {
    const i18n = await start({ saved: 'zh-TW', before: (code) => { if (code === 'vi') throw new TypeError('Failed to fetch') } })
    await i18n.setLocale('vi')
    expect(i18n.languagePreference()).toBe('zh-TW')
    expect(shown(i18n)).toEqual(ZH)
    expect(stored.get('office-lang')).toBe('zh-TW')
    expect(posted).toEqual([])
  })
  it('a failed file at the start shows English and keeps the saved language for next time', async () => {
    const i18n = await start({ saved: 'vi', before: () => { throw new TypeError('Failed to fetch') } })
    expect(i18n.t('settings.language')).toBe('Language')
    expect(i18n.locale()).toBe('en')
    expect(stored.get('office-lang')).toBe('vi')
  })
  it('an earlier request that fails does not undo the same choice made again', async () => {
    const requests = []
    const i18n = await start({ before: () => { requests.push(gate()); return requests.at(-1).opened } })
    const first = i18n.setLocale('vi')
    await i18n.setLocale('en')
    const again = i18n.setLocale('vi')
    requests[0].fail(new TypeError('Failed to fetch'))
    await first
    requests[1].open()
    await again
    expect(i18n.languagePreference()).toBe('vi')
    expect(shown(i18n)).toEqual(VI)
  })
})

describe('the L key', () => {
  it('goes through the listed languages in order, without Automatic', async () => {
    const i18n = await start({ saved: 'zh-TW' })
    const order = []
    for (let i = 0; i < 3; i++) {
      await i18n.setLocale(i18n.nextLanguage())
      order.push(i18n.locale())
    }
    expect(order).toEqual(['vi', 'en', 'zh-TW'])
  })
  it('switches between the two offered languages and saves the choice', async () => {
    const i18n = await start({ languages: ['vi-VN'] })
    expect(i18n.nextLanguage()).toBe('en')
    await i18n.setLocale(i18n.nextLanguage())
    expect(stored.get('office-lang')).toBe('en')
    expect(i18n.nextLanguage()).toBe('vi')
  })
})

describe('the setting', () => {
  const setting = async () => {
    const { LanguageSetting } = await import('../src/components/SettingsPanel.jsx')
    return renderToStaticMarkup(<LanguageSetting />)
  }
  const options = (html) => [...html.matchAll(/<option([^>]*)>([^<]*)</g)].map(([, attributes, text]) => [attributes.trim(), text])

  it('is a labelled native select with Automatic first and native names', async () => {
    await start()
    const html = await setting()
    expect(html).toMatch(/^<label[^>]*><span>Language<\/span><select data-language-setting/)
    expect(options(html)).toEqual([
      ['value="auto" selected=""', 'Automatic'],
      ['value="vi" lang="vi"', 'Tiếng Việt'],
      ['value="en" lang="en"', 'English'],
    ])
  })
  it('shows the choice, in the chosen language, with Traditional Chinese for who has it', async () => {
    await start({ saved: 'zh-TW' })
    expect(options(await setting())).toEqual([
      ['value="auto"', '自動'],
      ['value="vi" lang="vi"', 'Tiếng Việt'],
      ['value="en" lang="en"', 'English'],
      ['value="zh-TW" lang="zh-TW" selected=""', '繁體中文'],
    ])
  })
})

describe('roles and preview scenes follow the language', () => {
  it('names and duties', async () => {
    const i18n = await start()
    const { describeAgent } = await import('../src/config/roleInfo.js')
    const describeQa = () => describeAgent('s1~qa', { vendor: 'codex' })
    expect(describeQa()).toEqual({ title: 'Codex · QA', duty: 'Tests and reviews' })
    await i18n.setLocale('zh-TW')
    expect(describeQa()).toEqual({ title: 'Codex · QA', duty: '測試與審查' })
    expect(describeAgent('s1~qa', { vendor: 'claude', displayName: 'Mai', duty: 'arch' })).toEqual({ title: 'Mai · Claude', duty: '架構師' })
  })
  it('an unknown role is a developer, also when it is named like an object member', async () => {
    await start()
    const { describeAgent } = await import('../src/config/roleInfo.js')
    for (const role of ['nobody', 'constructor', '__proto__', 'toString']) {
      expect(describeAgent(`s1~${role}`, { duty: role })).toEqual({ title: 'Claude · Developer', duty: 'Writes and fixes code' })
    }
    expect(describeAgent('s1~ops', { duty: 'constructor' }).title).toBe('Claude · DevOps')
  })
  it('the preview button', async () => {
    const i18n = await start()
    const { ChibiLobby } = await import('../src/components/ChibiLobby.jsx')
    const html = () => renderToStaticMarkup(<svg><ChibiLobby /></svg>)
    expect(html()).toContain('aria-label="Preview: Going to bed. Next scene"')
    expect(html()).toContain('Preview · Going to bed ›')
    await i18n.setLocale('zh-TW')
    expect(html()).toContain('預覽 · 回床睡覺 ›')
  })
})

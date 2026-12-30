// spec_ref: docs/specs/office-chat.md AC1, AC4, AC5, AC6, AC9, AC11, AC12, AC14, AC17
import { beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import fs from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { stubLocaleFetch } from './helpers/localeFetch.js'

const host = vi.hoisted(() => ({ send: vi.fn(), read: vi.fn() }))
vi.mock('../src/transport/chatHost.js', () => ({ CHAT_BUILT_IN: true, chatHost: host }))
let fakeState = null
vi.mock('../src/systems/store', async (importOriginal) => {
  const real = await importOriginal()
  const useOfficeStore = (selector) => selector(fakeState)
  useOfficeStore.getState = () => fakeState
  useOfficeStore.setState = () => {}
  useOfficeStore.subscribe = () => () => {}
  return { ...real, useOfficeStore, __realStore: real.useOfficeStore }
})
const { __realStore } = await import('../src/systems/store')
const { officeChat } = await import('../src/systems/officeChat.js')
const { default: OfficeChat, fieldKey, openChat } = await import('../src/components/OfficeChat.jsx')
const { default: AgentInspector } = await import('../src/components/AgentInspector.jsx')
const { setLocale } = await import('../src/i18n.js')

const ID = 'claude-0123456789abcdef~dev'
const html = () => renderToStaticMarkup(<OfficeChat />)
const office = (ext = {}, over = {}) => {
  const { agents, ...base } = __realStore.getInitialState()
  fakeState = {
    ...base, reducedMotion: true, clearSelectedAgent: () => {},
    agents: { ...agents, [ID]: { ...agents.dev, id: ID, status: 'working' } },
    externalStatus: { [ID]: { status: 'working', vendor: 'claude', displayName: 'Mai', chat: true, ...ext } }, ...over,
  }
}
const run = async (work) => { work(); await new Promise((done) => setTimeout(done)) }

beforeEach(async () => {
  stubLocaleFetch()
  await setLocale('en')
  office()
  if (officeChat.getSnapshot().target) officeChat.choose('leave')
  if (officeChat.getSnapshot().pending) { openChat(ID); officeChat.choose('stop'); officeChat.choose('leave') }
})

describe('the box', () => {
  it('translates an open unnamed chat without reopening it', async () => {
    office({ displayName: undefined })
    openChat(ID)
    const title = () => html().match(/role="dialog" aria-modal="true" aria-label="([^"]+)"/)[1]
    const english = title()
    await setLocale('vi')
    expect(title()).toContain('Claude')
    expect(title()).not.toBe(english)
    await setLocale('en')
    expect(title()).toBe(english)
    officeChat.choose('leave')
  })
  it('is absent until it is opened', () => expect(html()).toBe(''))
  it('opens on the menu, with narration and no name plate', () => {
    openChat(ID)
    expect(html()).toMatch(/role="dialog" aria-modal="true" aria-label="Mai · Claude"/)
    expect(html()).toMatch(/data-chat-note="status"[^>]*>Mai: Working\.</)
    expect([...html().matchAll(/data-chat-option="(\w+)"/g)].map((m) => m[1])).toEqual(['talk', 'last', 'status', 'leave'])
    expect(html()).not.toContain('data-chat-name')
    expect(host.read).not.toHaveBeenCalled()
  })
  it('says why there is no channel', () => {
    office({ chat: undefined })
    openChat(ID)
    expect(html()).toContain('not managed by Orca')
    expect(html()).not.toContain('data-chat-option="talk"')
  })
  it('the field names the agent, warns and counts characters', () => {
    openChat(ID)
    officeChat.choose('talk')
    expect(html()).toContain('Message to Mai. This is a real coding agent and it can change files.')
    expect(html()).toMatch(/0\/8000/)
    expect(html()).toMatch(/<button type="submit"[^>]*disabled=""/)
    officeChat.setDraft('😀'.repeat(8000))
    expect(html()).toContain('8000/8000')
    expect(html()).not.toContain('disabled=""')
    officeChat.setDraft('x'.repeat(8001))
    expect(html()).toMatch(/<button type="submit"[^>]*disabled=""/)
    officeChat.setDraft('')
  })
  it('shows an agent\'s markup as text, under its name', async () => {
    const text = '<img src=x onerror=alert(1)> [link](javascript:alert(1)) <script>x</script>'
    host.read.mockResolvedValueOnce({ ok: true, state: 'done', busy: false, entries: [{ role: 'assistant', text }], last: null })
    openChat(ID)
    await run(() => officeChat.choose('last'))
    expect(html()).toContain('data-chat-name="true">Mai · Claude<')
    expect(html()).toContain('&lt;img src=x onerror=alert(1)&gt; [link](javascript:alert(1)) &lt;script&gt;')
    expect(html()).not.toMatch(/<script|<a |onerror="/)
  })
  it('keeps the name and look of an agent that left the office', () => {
    office({ vendor: 'codex' })
    openChat(ID)
    fakeState = { ...fakeState, agents: {}, externalStatus: {} }
    expect(html()).toContain('Mai is no longer shown in the office.')
    expect(html()).toContain('/skins/codex.png')
  })
  it('every result has its own narration, in both languages', async () => {
    for (const lang of ['en', 'zh-TW']) {
      await setLocale(lang)
      const seen = new Set()
      for (const result of ['started', 'accepted', 'blocked', 'closed', 'not_found', 'refused', 'invalid', 'unavailable', 'unknown']) {
        host.read.mockResolvedValue({ ok: false })
        host.send.mockResolvedValueOnce({ result })
        openChat(ID)
        officeChat.choose('talk')
        officeChat.setDraft('Hello')
        await run(() => officeChat.send())
        await run(() => {})
        const note = new RegExp(`data-chat-note="${result}"[^>]*>([^<]+)<`).exec(html())
        expect(note, result).toBeTruthy()
        expect(note[1]).not.toMatch(/officeChat|\{\d\}/)
        expect(html()).not.toContain('data-chat-name')
        seen.add(note[1])
        if (officeChat.getSnapshot().pending) officeChat.choose('stop')
        officeChat.choose('leave')
      }
      expect(seen.size).toBe(9)
    }
  })
  it('the closed box leaves a button while a message is pending', async () => {
    host.read.mockResolvedValue({ ok: false })
    host.send.mockResolvedValueOnce({ result: 'accepted' })
    openChat(ID)
    officeChat.choose('talk')
    officeChat.setDraft('Hello')
    await run(() => officeChat.send())
    await run(() => {})
    officeChat.choose('leave')
    expect(html()).toMatch(/data-chat-pending="waiting"[^>]*>Mai: waiting</)
  })
})

describe('keys of the text field (AC4)', () => {
  it('Enter sends, Shift+Enter does not, and composing keys belong to the input method', () => {
    expect(fieldKey({ key: 'Enter' })).toBe('send')
    expect(fieldKey({ key: 'Enter', shiftKey: true })).toBe(null)
    expect(fieldKey({ key: 'a' })).toBe(null)
    expect(fieldKey({ key: 'Enter', nativeEvent: { isComposing: true } })).toBe('compose')
    expect(fieldKey({ key: 'Enter', keyCode: 229 })).toBe('compose')
    expect(fieldKey({ key: 'Escape', isComposing: true })).toBe('compose')
  })
})

describe('the inspector button (AC1)', () => {
  const card = () => renderToStaticMarkup(<svg><AgentInspector /></svg>)
  it('is there for a running agent, inside the card and inside the scene', () => {
    const feed = Array.from({ length: 5 }, (_, i) => ({ id: i, agentId: ID, message: 'x', timestamp: 1 }))
    for (const [w, h, sceneScale] of [[800, 560, 1.5], [800, 560, 0.4], [580, 300, 0.5]]) {
      office({ task: 'Edit' }, { selectedAgent: ID, eventFeed: feed, activeWorkflow: 'Review', sceneScale, sceneBounds: { minX: 0, minY: 0, w, h } })
      const markup = card()
      expect(markup).toMatch(/role="button" tabindex="0" aria-label="Chat · Mai" data-chat-open/)
      const [, y, s] = /translate\([-\d.]+, ([-\d.]+)\) scale\(([\d.]+)\)/.exec(markup).map(Number)
      const height = Number(/<rect x="0" y="0" width="200" height="([\d.]+)"/.exec(markup)[1])
      const [, top, tall] = /data-chat-open="true"[^>]*><rect x="10" y="([\d.]+)" width="180" height="([\d.]+)"/.exec(markup).map(Number)
      expect(top + tall).toBeLessThan(height)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y + height * s).toBeLessThanOrEqual(h)
    }
  })
  it('is not there for the decorative roster', () => {
    office({}, { selectedAgent: 'dev' })
    expect(card()).not.toContain('data-chat-open')
  })
})

it('every string exists in both languages (AC16 of Boss mode covers its own)', () => {
  const [en, zh] = ['en', 'zh-TW'].map((file) => JSON.parse(fs.readFileSync(`src/locales/${file}.json`, 'utf8')).officeChat)
  const keys = (value, path = '') => (typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => keys(v, `${path}.${k}`)) : [path])
  const holes = (value) => (typeof value === 'object' ? Object.values(value).map(holes) : (value.match(/\{\d\}/g) || []).sort().join())
  expect(keys(zh)).toEqual(keys(en))
  expect(holes(zh)).toEqual(holes(en))
  const source = fs.readFileSync('src/systems/officeChat.js', 'utf8')
  for (const [, key] of source.matchAll(/key: '(\w+)'/g)) expect(en.note[key], key).toBeTruthy()
})

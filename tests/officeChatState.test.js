// spec_ref: docs/specs/office-chat.md AC2, AC3, AC6, AC11, AC12, AC13, AC17
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createOfficeChat } from '../src/systems/officeChat.js'

const mai = { id: 'claude-1~dev', session: 'claude-1', name: 'Mai', title: 'Mai · Claude', vendor: 'claude', chat: true }
const kim = { ...mai, id: 'codex-2~dev', session: 'codex-2', name: 'Kim', title: 'Kim · codex', vendor: 'codex' }
const u = (text) => ({ role: 'user', text })
const a = (text) => ({ role: 'assistant', text })
const reply = (entries, over = {}) => ({ ok: true, state: 'done', busy: false, entries, limited: false, last: null, ...over })
const MINUTE = 60_000

let host, chat, conversation
const now = () => chat.getSnapshot()
const flush = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
async function sendText(text, result = 'accepted') {
  host.send.mockResolvedValueOnce({ result })
  chat.choose(chat.options()[0]) // Talk or Edit
  chat.setDraft(text)
  chat.send()
  await flush()
}

beforeEach(() => {
  vi.useFakeTimers()
  conversation = reply([])
  host = { send: vi.fn(async () => ({ result: 'accepted' })), read: vi.fn(async () => conversation) }
  chat = createOfficeChat(host)
})
afterEach(() => vi.useRealTimers())

describe('opening', () => {
  it('starts no command, and neither do Status and Leave', async () => {
    chat.open(mai)
    expect(now()).toMatchObject({ target: mai, view: 'menu', note: { key: 'status' } })
    expect(chat.options()).toEqual(['talk', 'last', 'status', 'leave'])
    chat.choose('status')
    expect(now().note).toEqual({ key: 'status', full: true })
    chat.choose('leave')
    expect(now().target).toBe(null)
    await flush(10 * MINUTE)
    expect(host.read).not.toHaveBeenCalled()
    expect(host.send).not.toHaveBeenCalled()
  })
  it('without a channel it says why and offers only Status and Leave', () => {
    chat.open({ ...mai, chat: false })
    expect(now().note.key).toBe('notManaged')
    expect(chat.options()).toEqual(['status', 'leave'])
    chat = createOfficeChat(null)
    chat.open(mai)
    expect(now().note.key).toBe('noHost')
    expect(chat.options()).toEqual(['status', 'leave'])
  })
})

describe('sending', () => {
  it.each(['started', 'accepted'])('%s: clears the draft and waits', async (result) => {
    chat.open(mai)
    await sendText(' Hello\r\n', result)
    expect(host.send.mock.calls).toEqual([['claude-1', 'Hello']])
    expect(now()).toMatchObject({ view: 'menu', note: { key: result }, drafts: { [mai.id]: '' }, pending: { status: 'waiting' } })
    expect(chat.options()).toEqual(['stop', 'last', 'status', 'leave'])
  })
  it.each(['blocked', 'closed', 'not_found', 'refused', 'invalid', 'unavailable', 'unknown'])('%s: keeps the text and waits for nothing', async (result) => {
    chat.open(mai)
    await sendText('Hello', result)
    expect(now()).toMatchObject({ view: 'failed', note: { key: result }, drafts: { [mai.id]: 'Hello' }, pending: null })
    expect(chat.options()).toEqual(['edit', 'leave'])
    await flush(MINUTE)
    expect(host.send).toHaveBeenCalledTimes(1)
    expect(host.read).toHaveBeenCalledTimes(1) // only the read before sending
    chat.choose('edit')
    expect(now().view).toBe('talk')
  })
  it('treats a broken host answer as unknown', async () => {
    for (const broken of [() => Promise.reject(new Error('C:/secret')), async () => null, async () => ({ result: 'ok' }), () => { throw new Error('x') }]) {
      chat = createOfficeChat({ ...host, send: broken })
      chat.open(mai)
      chat.choose('talk')
      chat.setDraft('Hello')
      await chat.send()
      expect(now().note).toEqual({ key: 'unknown' })
    }
  })
  it.each([['', 'empty'], ['x'.repeat(8001), 'long'], ['/clear', 'command'], ['!dir', 'command']])('refuses %.8s without a command', async (text, reason) => {
    chat.open(mai)
    chat.choose('talk')
    chat.setDraft(text)
    await chat.send()
    expect(now()).toMatchObject({ view: 'failed', note: { key: 'invalid', reason } })
    expect(host.read).not.toHaveBeenCalled()
    expect(host.send).not.toHaveBeenCalled()
  })
  it('sends once, however often Send is pressed', async () => {
    chat.open(mai)
    chat.choose('talk')
    chat.setDraft('Hello')
    chat.send(); chat.send()
    expect(now()).toMatchObject({ view: 'busy', note: { key: 'sending' } })
    expect(chat.options()).not.toContain('talk')
    await flush()
    chat.send()
    await flush()
    expect(host.send).toHaveBeenCalledTimes(1)
  })
  it('keeps a draft for each agent', () => {
    chat.open(mai); chat.choose('talk'); chat.setDraft('to Mai'); chat.choose('leave')
    chat.open(kim); chat.choose('talk'); chat.setDraft('to Kim'); chat.choose('leave')
    expect(now().drafts).toEqual({ [mai.id]: 'to Mai', [kim.id]: 'to Kim' })
  })
  it('a failure that arrives after the box closed is kept for the button', async () => {
    let answer
    host.send.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    chat.open(mai); chat.choose('talk'); chat.setDraft('Hello'); chat.send()
    await flush()
    chat.choose('leave')
    chat.open(mai)
    expect(now().note.key).toBe('sending')
    chat.choose('leave')
    answer({ result: 'blocked' })
    await flush()
    expect(now()).toMatchObject({ target: null, pending: { status: 'failed' } })
    chat.open(mai)
    expect(now()).toMatchObject({ view: 'failed', note: { key: 'blocked' }, drafts: { [mai.id]: 'Hello' }, pending: null })
  })
})

describe('waiting', () => {
  it('reads every 3 seconds, shows the answer, then the menu', async () => {
    chat.open(mai)
    await sendText('Hello')
    expect(host.read).toHaveBeenCalledTimes(1)
    await flush(2999)
    expect(host.read).toHaveBeenCalledTimes(1)
    await flush(1)
    expect(host.read).toHaveBeenCalledTimes(2)
    conversation = reply([u('Hello'), a('Hi!')])
    await flush(3000)
    expect(now()).toMatchObject({ view: 'lines', lines: [{ text: 'Hi!' }] })
    await flush(MINUTE)
    expect(host.read).toHaveBeenCalledTimes(3)
    chat.finish()
    expect(now()).toMatchObject({ view: 'menu', note: { key: 'status' }, pending: null })
  })
  it('puts what the app has to say around the text, never in it', async () => {
    chat.open(mai)
    await sendText('Hello')
    conversation = reply([u('Hello'), a('Long\n… (truncated)')], { state: null })
    await flush(3000)
    expect(now().lines).toEqual([{ text: 'Long\n… (truncated)' }, { key: 'cut' }, { key: 'unconfirmed' }])
    chat.finish()
    await sendText('Again')
    conversation = reply([], { last: 'News' })
    await flush(3000)
    expect(now().lines).toEqual([{ key: 'unclear' }, { text: 'News' }])
  })
  it('with the box closed it reads every 10 seconds and only changes the button', async () => {
    chat.open(mai)
    await sendText('Hello')
    chat.choose('leave')
    await flush(3000) // the read that was already planned
    const reads = host.read.mock.calls.length
    await flush(9999)
    expect(host.read).toHaveBeenCalledTimes(reads)
    conversation = reply([u('Hello'), a('Hi!')])
    await flush(1)
    expect(now()).toMatchObject({ target: null, pending: { status: 'replied', target: mai } })
    chat.open(mai)
    expect(now().lines).toEqual([{ text: 'Hi!' }])
    chat.choose('leave') // before the last page: the answer is not lost
    expect(now().pending.status).toBe('replied')
    chat.open(mai)
    chat.finish()
    expect(now().pending).toBe(null)
  })
  it('allows one message at a time in the whole office', async () => {
    chat.open(mai)
    await sendText('Hello')
    chat.choose('leave')
    chat.open(kim)
    expect(now().note).toEqual({ key: 'oneAtATime', other: 'Mai' })
    expect(chat.options()).toEqual(['last', 'status', 'leave'])
    conversation = reply([u('Hello'), a('Hi!')])
    await flush(10_000)
    expect(now()).toMatchObject({ target: kim, view: 'menu' }) // Mai's answer does not appear as Kim's
    expect(chat.options()).toContain('talk')
  })
  it('stop: forgets the message, also while a read is running', async () => {
    chat.open(mai)
    await sendText('Hello')
    let answer
    host.read.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    await flush(3000)
    chat.choose('stop')
    answer(reply([u('Hello'), a('Hi!')]))
    await flush(MINUTE)
    expect(now()).toMatchObject({ view: 'menu', note: { key: 'status' }, pending: null })
    expect(host.read).toHaveBeenCalledTimes(2)
  })
  it('gives up after 30 minutes, through failed reads too, and can check again', async () => {
    chat.open(mai)
    await sendText('Hello')
    host.read.mockRejectedValue(new Error('down'))
    await flush(30 * MINUTE - 3000)
    expect(now().pending.status).toBe('waiting')
    await flush(3000)
    expect(now()).toMatchObject({ note: { key: 'stopped' }, pending: { status: 'stopped' } })
    expect(chat.options()).toEqual(['again', 'talk', 'last', 'status', 'leave'])
    const reads = host.read.mock.calls.length
    await flush(10 * MINUTE)
    expect(host.read).toHaveBeenCalledTimes(reads)
    host.read.mockResolvedValue(reply([u('Hello'), a('Hi!')]))
    chat.choose('again')
    expect(now().note.key).toBe('waiting')
    await flush()
    expect(now().lines).toEqual([{ text: 'Hi!' }])
  })
  it('an answer waits until the user is back at the menu', async () => {
    chat.open(mai)
    await sendText('Hello')
    conversation = reply([a('Old')], { ...reply([]), entries: [a('Old')], state: 'working', busy: true })
    chat.choose('last')
    await flush()
    expect(now().lines).toEqual([{ text: 'Old' }])
    conversation = reply([a('Old'), u('Hello'), a('Hi!')])
    await flush(3000)
    expect(now()).toMatchObject({ lines: [{ text: 'Old' }], pending: { status: 'replied' } })
    const { turn } = now()
    chat.finish()
    expect(now()).toMatchObject({ view: 'lines', lines: [{ text: 'Hi!' }], turn: turn + 1 })
  })
})

describe('last message', () => {
  it('reads once when chosen', async () => {
    conversation = reply([a('Entry')], { last: 'From the list' })
    chat.open(mai)
    chat.choose('last')
    expect(now().note.key).toBe('reading')
    await flush()
    expect(now().lines).toEqual([{ text: 'From the list' }])
    expect(host.read).toHaveBeenCalledTimes(1)
  })
  it('says when there is none, or when the read failed', async () => {
    chat.open(mai)
    chat.choose('last')
    await flush()
    expect(now()).toMatchObject({ view: 'menu', note: { key: 'noMessage' } })
    conversation = { ok: false }
    chat.choose('last')
    await flush()
    expect(now().note.key).toBe('readFailed')
  })
  it('does not come back after the box was closed', async () => {
    conversation = reply([a('Entry')])
    chat.open(mai)
    chat.choose('last')
    chat.choose('leave')
    await flush()
    expect(now()).toMatchObject({ target: null, view: 'menu', lines: null })
  })
})

it('stores and logs nothing', async () => {
  const spies = ['log', 'info', 'warn', 'error', 'debug'].map((level) => vi.spyOn(console, level))
  const setItem = vi.fn()
  vi.stubGlobal('localStorage', { setItem, getItem: () => null })
  chat.open(mai)
  await sendText('private text', 'unknown')
  host.read.mockRejectedValue(new Error('private text'))
  await sendText('private text')
  await flush(MINUTE)
  for (const spy of spies) { expect(spy).not.toHaveBeenCalled(); spy.mockRestore() }
  expect(setItem).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

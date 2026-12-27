/**
 * Characterization tests for the web status transport (/api/status polling + SSE), issue #4.
 *
 * Driven only through the public inferStatus exports so the same file must pass before and after
 * the transport is extracted. Covers what the neighbouring suites leave open: poll cadence, the
 * conditional-request header, reconnect timing, wire dedup, malformed frames and teardown.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  createFilePollingState, pollFileStatusOnce, startStatusIntegration,
} from '../src/inference/inferStatus.js'

const DEBOUNCE_MS = 150
const GLOBALS = ['window', 'EventSource', 'BroadcastChannel', 'fetch']

class FakeEventSource {
  static all = []
  static get last() { return FakeEventSource.all.at(-1) }
  constructor(url) {
    this.url = url
    this.closed = false
    this.listeners = {}
    FakeEventSource.all.push(this)
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn) }
  close() { this.closed = true }
  open() { this.listeners.open.forEach(fn => fn()) }
  status(data) { this.listeners.status.forEach(fn => fn({ data })) }
  fail() { this.onerror() }
}

function response({ status = 200, etag = null, body = 'null' } = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: name => (name.toLowerCase() === 'etag' ? etag : null) },
    text: async () => body,
  }
}

function payload(task, seq = '1000') {
  return JSON.stringify({
    type: 'office-status', source: 'claude-cli', _seq: seq,
    agents: [{ role: 'dev', status: 'working', task }],
  })
}

function makeStore() {
  const state = {
    externalStatus: {}, statusSource: 'organic', activeWorkflow: null,
    setObservedActivity: vi.fn(), markIntegrationProbe: vi.fn(), applyExternalStatus: vi.fn(),
    clearExternalStatus: vi.fn(), setActiveWorkflow: vi.fn(), pruneHelpers: vi.fn(),
    setTokens: vi.fn(), setEffort: vi.fn(), setHelpers: vi.fn(),
  }
  return { state, store: { getState: () => state } }
}

const appliedTasks = state => state.applyExternalStatus.mock.calls.map(([updates]) => updates[0].task)

let saved
let stop

beforeEach(() => {
  vi.useFakeTimers()
  saved = GLOBALS.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)])
  FakeEventSource.all = []
  const stubs = {
    window: {
      location: { protocol: 'http:', origin: 'http://localhost', search: '', hash: '' },
      parent: null, addEventListener() {}, removeEventListener() {},
    },
    EventSource: FakeEventSource,
    BroadcastChannel: undefined,
    fetch: vi.fn(async () => response({ status: 304 })),
  }
  for (const [name, value] of Object.entries(stubs)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  }
})

afterEach(() => {
  stop?.()
  stop = null
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  }
  vi.useRealTimers()
})

function start() {
  const { state, store } = makeStore()
  stop = startStatusIntegration(store)
  return state
}

/** Virtual-time offsets of every fetch made during the next `ms`. */
async function recordFetchTimes(ms, respond) {
  const startedAt = Date.now()
  const times = []
  globalThis.fetch = vi.fn(async () => {
    times.push(Date.now() - startedAt)
    return respond(times.length)
  })
  await vi.advanceTimersByTimeAsync(ms)
  return times
}

describe('GET /api/status request contract', () => {
  it('sends no validator first, then echoes the last ETag in If-None-Match', async () => {
    const state = createFilePollingState()
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(response({ etag: '"v1"', body: payload('one') }))
      .mockResolvedValueOnce(response({ status: 304 }))
      .mockResolvedValueOnce(response({ status: 304 }))
    const callback = vi.fn()

    const results = []
    for (let i = 0; i < 3; i++) results.push(await pollFileStatusOnce(fetchImpl, state, callback))

    expect(fetchImpl.mock.calls).toEqual([
      ['/api/status', { headers: {} }],
      ['/api/status', { headers: { 'If-None-Match': '"v1"' } }],
      // A 304 without an ETag header must not forget the validator.
      ['/api/status', { headers: { 'If-None-Match': '"v1"' } }],
    ])
    expect(results).toEqual([
      { ok: true, delivered: true }, { ok: true, unchanged: true }, { ok: true, unchanged: true },
    ])
    expect(callback).toHaveBeenCalledOnce()
  })

  it.each([401, 500, 503])('HTTP %i reports failure without entering unreachable backoff', async (status) => {
    const state = createFilePollingState()
    state.consecutive404 = 10
    const callback = vi.fn()

    const result = await pollFileStatusOnce(vi.fn(async () => response({ status })), state, callback)

    expect(result).toEqual({ ok: false, status })
    expect(state).toMatchObject({ consecutive404: 0, skipTick: 0, inFlight: false })
    expect(callback).toHaveBeenCalledOnce()
    expect(callback.mock.calls[0][0]).toBeNull()
  })

  it('a throwing consumer is not mistaken for a network failure', async () => {
    const state = createFilePollingState()
    const result = await pollFileStatusOnce(
      vi.fn(async () => response({ etag: '"v1"', body: payload('one') })),
      state,
      () => { throw new Error('render failed') },
    )

    expect(result).toEqual({ ok: true, delivered: true })
    expect(state).toMatchObject({ consecutive404: 0, inFlight: false, lastEtag: '"v1"' })
  })
})

describe('polling cadence', () => {
  it('without EventSource, idles from 1s up to an 8s cap', async () => {
    globalThis.EventSource = undefined
    start()

    const times = await recordFetchTimes(35_000, () => response({ status: 304 }))

    // Five polls at 1s, then 2s, 4s, 8s, 8s, 8s.
    expect(times).toEqual([1000, 2000, 3000, 4000, 5000, 7000, 11_000, 19_000, 27_000, 35_000])
  })

  it('returns to 1s as soon as a poll delivers new data', async () => {
    globalThis.EventSource = undefined
    start()

    const times = await recordFetchTimes(13_000, n => (
      n === 7 ? response({ etag: '"new"', body: payload('new') }) : response({ status: 304 })
    ))

    expect(times).toEqual([1000, 2000, 3000, 4000, 5000, 7000, 11_000, 12_000, 13_000])
  })

  it('polls fast until SSE opens, then drops to one request per 10s', async () => {
    start()
    expect(FakeEventSource.last.url).toBe('/api/status/stream')
    expect(await recordFetchTimes(2000, () => response({ status: 304 }))).toEqual([1000, 2000])

    FakeEventSource.last.open()

    expect(await recordFetchTimes(30_000, () => response({ status: 304 }))).toEqual([10_000, 20_000, 30_000])
  })
})

describe('SSE delivery', () => {
  it('drops byte-identical frames but delivers different bytes that share a _seq', async () => {
    const state = start()
    const es = FakeEventSource.last

    for (const task of ['one', 'one', 'two']) {
      es.status(payload(task, '1000'))
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    }

    expect(appliedTasks(state)).toEqual(['one', 'two'])
  })

  it('re-delivers an identical snapshot after a reconnect', async () => {
    const state = start()
    FakeEventSource.last.status(payload('same'))
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)

    FakeEventSource.last.fail()
    await vi.advanceTimersByTimeAsync(2000)
    expect(FakeEventSource.all).toHaveLength(2)
    FakeEventSource.last.status(payload('same'))
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)

    expect(appliedTasks(state)).toEqual(['same', 'same'])
  })

  it('a malformed frame clears observation, keeps the connection, and the next frame applies', async () => {
    const state = start()
    const es = FakeEventSource.last

    es.status('{not json')
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    expect(state.setObservedActivity.mock.calls).toEqual([[null]])
    expect(state.applyExternalStatus).not.toHaveBeenCalled()
    expect(state.markIntegrationProbe).not.toHaveBeenCalled()

    es.status(payload('recovered'))
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    expect(appliedTasks(state)).toEqual(['recovered'])
    expect(es.closed).toBe(false)
    expect(FakeEventSource.all).toHaveLength(1)
  })
})

describe('SSE reconnect and teardown', () => {
  it('reconnects after 2s, 4s, 8s and 16s, closing each dead connection', async () => {
    start()

    for (const [i, delay] of [2000, 4000, 8000, 16_000].entries()) {
      const dead = FakeEventSource.last
      dead.fail()
      expect(dead.closed).toBe(true)
      await vi.advanceTimersByTimeAsync(delay - 1)
      expect(FakeEventSource.all).toHaveLength(i + 1)
      await vi.advanceTimersByTimeAsync(1)
      expect(FakeEventSource.all).toHaveLength(i + 2)
    }
  })

  it.each([
    ['resets the reconnect delay once a connection stays open for 10s', 10_000, 2000],
    ['keeps escalating when a connection drops before 10s', 9999, 8000],
  ])('%s', async (_name, uptime, expectedDelay) => {
    start()
    FakeEventSource.last.fail()
    await vi.advanceTimersByTimeAsync(2000)
    FakeEventSource.last.fail()
    await vi.advanceTimersByTimeAsync(4000)
    expect(FakeEventSource.all).toHaveLength(3)

    FakeEventSource.last.open()
    await vi.advanceTimersByTimeAsync(uptime)
    FakeEventSource.last.fail()

    await vi.advanceTimersByTimeAsync(expectedDelay - 1)
    expect(FakeEventSource.all).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(FakeEventSource.all).toHaveLength(4)
  })

  it('cleanup closes SSE, clears every timer and ignores late events', async () => {
    const state = start()
    const es = FakeEventSource.last
    es.open()
    es.status(payload('pending')) // still inside the debounce window at cleanup

    state.markIntegrationProbe.mockClear()
    stop()
    stop = null
    expect(es.closed).toBe(true)
    expect(vi.getTimerCount()).toBe(0)

    es.status(payload('late'))
    es.fail()
    await vi.advanceTimersByTimeAsync(120_000)

    expect(state.applyExternalStatus).not.toHaveBeenCalled()
    expect(state.markIntegrationProbe).not.toHaveBeenCalled()
    expect(globalThis.fetch).not.toHaveBeenCalled()
    expect(FakeEventSource.all).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cleanup while a reconnect is pending cancels it', async () => {
    start()
    FakeEventSource.last.fail()

    stop()
    stop = null
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(120_000)

    expect(FakeEventSource.all).toHaveLength(1)
  })
})

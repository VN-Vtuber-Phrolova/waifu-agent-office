/** Desktop live path: an unavailable source is not an empty office, and polling must survive it. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useOfficeStore } from '../src/systems/store.js'
import { trackOffice } from '../src/transport/liveOffice.js'
import { startIdleGapInference, _resetIdleGapState } from '../src/inference/idleGapInfer.js'

const ID = 'claude-0123456789abcdef~dev'
const agent = { agentId: ID, session: 'claude-0123456789abcdef', vendor: 'claude', label: 'claude', status: 'working' }
const live = () => ({ mode: 'Orca + hooks', agents: [{ ...agent }] })
const state = () => useOfficeStore.getState()
let stop
let stopIdle

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-26T12:00:00'))
  vi.stubGlobal('document', { title: '' })
  state().initAgents?.()
  state().clearExternalStatus()
  useOfficeStore.setState({ eventFeed: [], activityLog: [] })
  _resetIdleGapState()
})
afterEach(() => {
  stop?.()
  stopIdle?.()
  stop = stopIdle = undefined
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('trackOffice', () => {
  it('keeps the last known agents through a failed poll, marks the source, then recovers', async () => {
    const read = vi.fn().mockResolvedValueOnce(live()).mockRejectedValueOnce(new Error('down')).mockResolvedValue(live())
    stop = trackOffice(useOfficeStore, read)
    await vi.advanceTimersByTimeAsync(0)
    expect(state().agents[ID]).toBeTruthy()
    await vi.advanceTimersByTimeAsync(3000)
    expect(state().agents[ID]).toBeTruthy()
    expect(state().externalStatus[ID].status).toBe('working')
    expect(document.title).toContain('Unavailable')
    expect(document.title).not.toContain('0 active')
    expect(state().integrationHealth.state).toBe('degraded')
    await vi.advanceTimersByTimeAsync(3000)
    expect(document.title).toContain('1 active')
    expect(state().integrationHealth.state).toBe('online')
  })

  it('knows which sessions can chat, also while an inferred status is shown', async () => {
    const other = { ...agent, agentId: 'claude-hook~dev', session: 'claude-hook', chat: false }
    const read = vi.fn(async () => ({ mode: 'Orca + hooks', agents: [{ ...agent, chat: true }, other] }))
    stop = trackOffice(useOfficeStore, read)
    await vi.advanceTimersByTimeAsync(0)
    expect(state().externalStatus[ID].chat).toBe(true)
    expect(state().externalStatus['claude-hook~dev'].chat).toBeUndefined()
    state().applyExternalStatus([{ agentId: ID, status: 'thinking' }], { source: 'idle-gap-infer' })
    expect(state().externalStatus[ID]).toMatchObject({ status: 'thinking', chat: true })
    expect(state().externalStatus[ID].session).toBeUndefined()
  })

  it('expires the retained agents when the outage does not end', async () => {
    const read = vi.fn().mockResolvedValueOnce(live()).mockRejectedValue(new Error('down'))
    stop = trackOffice(useOfficeStore, read)
    await vi.advanceTimersByTimeAsync(306000)
    expect(state().agents[ID]).toBeUndefined()
    expect(state().externalStatus).toEqual({})
  })

  it('still clears the room at once on a successful empty list', async () => {
    const read = vi.fn().mockResolvedValueOnce(live()).mockResolvedValue({ mode: 'Orca + hooks', agents: [] })
    stop = trackOffice(useOfficeStore, read)
    await vi.advanceTimersByTimeAsync(3000)
    expect(state().agents[ID]).toBeUndefined()
    expect(document.title).toContain('0 active')
  })

  it('keeps polling after a malformed snapshot', async () => {
    const read = vi.fn().mockResolvedValueOnce({ mode: 'broken' })
      .mockResolvedValueOnce({ mode: 'broken', agents: [null] }).mockResolvedValue(live())
    stop = trackOffice(useOfficeStore, read)
    await vi.advanceTimersByTimeAsync(6000)
    expect(read).toHaveBeenCalledTimes(3)
    expect(state().agents[ID]).toBeTruthy()
  })

  it('does not log a new working event each time idle-gap inference meets an unchanged poll', async () => {
    stop = trackOffice(useOfficeStore, async () => live())
    await vi.advanceTimersByTimeAsync(0)
    const since = state().externalStatus[ID].changedAt
    stopIdle = startIdleGapInference(useOfficeStore)
    await vi.advanceTimersByTimeAsync(180000)
    expect(state().eventFeed.filter((e) => e.agentId === ID && e.status === 'working')).toHaveLength(1)
    expect(state().externalStatus[ID].changedAt).toBe(since)
    expect(state().externalStatus[ID].expiresAt).toBeGreaterThan(Date.now())
  })

  it('reads at once when a hidden page is shown again, and never twice at a time', async () => {
    const page = Object.assign(new EventTarget(), { title: '', visibilityState: 'hidden' })
    vi.stubGlobal('document', page)
    const turn = (visibilityState) => {
      page.visibilityState = visibilityState
      page.dispatchEvent(new Event('visibilitychange'))
    }
    let finish
    const read = vi.fn().mockResolvedValueOnce(live())
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
      .mockResolvedValue(live())
    stop = trackOffice(useOfficeStore, read)
    await vi.advanceTimersByTimeAsync(1000)
    turn('hidden')
    expect(read).toHaveBeenCalledTimes(1)
    turn('visible')
    expect(read).toHaveBeenCalledTimes(2)
    expect(document.title).not.toContain('active')
    turn('visible')
    await vi.advanceTimersByTimeAsync(3000)
    expect(read).toHaveBeenCalledTimes(2)
    finish({ mode: 'Orca + hooks', agents: [] })
    await vi.advanceTimersByTimeAsync(0)
    expect(document.title).toContain('0 active')
    await vi.advanceTimersByTimeAsync(3000)
    expect(read).toHaveBeenCalledTimes(3)
    stop()
    turn('visible')
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('stops polling and ignores an in-flight read after teardown', async () => {
    let finish
    const read = vi.fn(() => new Promise((resolve) => { finish = resolve }))
    trackOffice(useOfficeStore, read)()
    finish(live())
    await vi.advanceTimersByTimeAsync(10000)
    expect(read).toHaveBeenCalledTimes(1)
    expect(state().agents[ID]).toBeUndefined()
  })
})

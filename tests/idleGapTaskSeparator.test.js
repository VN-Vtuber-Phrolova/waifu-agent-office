/** idleGapInfer: a tool change must reset the silence clock whatever characters the task contains. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { create } from 'zustand'
import { startIdleGapInference, _resetIdleGapState } from '../src/inference/idleGapInfer.js'

describe('idle-gap inference with separators in the task', () => {
  let stop
  beforeEach(() => { vi.useFakeTimers(); _resetIdleGapState() })
  afterEach(() => { stop?.(); vi.useRealTimers() })

  it.each([
    ['cd app; npm test', 'cd app; npm run build'],
    ['Edit', 'Bash'],
  ])('resets the clock when the task goes from %j to %j', async (before, after) => {
    const applyExternalStatus = vi.fn()
    const store = create(() => ({
      agents: { dev: { status: 'working' } },
      externalStatus: { dev: { status: 'working', task: before } },
      applyExternalStatus,
    }))
    stop = startIdleGapInference(store)
    await vi.advanceTimersByTimeAsync(40000)
    store.setState({ externalStatus: { dev: { status: 'working', task: after } } })
    await vi.advanceTimersByTimeAsync(30000)
    expect(applyExternalStatus).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(30000)
    expect(applyExternalStatus).toHaveBeenCalled()
  })
})

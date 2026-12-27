import { describe, expect, it, vi } from 'vitest'
import { BOSS_LOOKS, BOSS_NAME_MAX, cleanBossName, createBossPreferences } from '../src/systems/bossPreferences.js'

const memory = (value = null) => {
  const storage = { value, getItem: vi.fn(() => storage.value), setItem: vi.fn((_, next) => { storage.value = next }) }
  return storage
}

describe('Boss preferences', () => {
  it('is off by default and writes nothing until a change', () => {
    const storage = memory()
    expect(createBossPreferences(storage).getSnapshot()).toEqual({ enabled: false, name: '', look: 'navy' })
    expect(storage.setItem).not.toHaveBeenCalled()
  })
  it('restores on/off, name and look after a reload', () => {
    const storage = memory()
    createBossPreferences(storage).update({ enabled: true, name: 'Sếp Nghĩa', look: 'plum' })
    expect(createBossPreferences(storage).getSnapshot()).toEqual({ enabled: true, name: 'Sếp Nghĩa', look: 'plum' })
  })
  it('keeps one reference and stays silent when nothing changes', () => {
    const prefs = createBossPreferences(memory())
    const listener = vi.fn()
    const stop = prefs.subscribe(listener)
    const before = prefs.getSnapshot()
    prefs.update({ enabled: false, name: '   ' })
    expect(prefs.getSnapshot()).toBe(before)
    expect(listener).not.toHaveBeenCalled()
    prefs.update({ enabled: true })
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    prefs.update({ enabled: false })
    expect(listener).toHaveBeenCalledTimes(1)
  })
  it('cleans the name and rejects an unknown look', () => {
    expect(cleanBossName('  Big\n\tBoss  ')).toBe('Big Boss')
    expect(cleanBossName('x'.repeat(40))).toHaveLength(BOSS_NAME_MAX)
    expect(Array.from(cleanBossName('👑'.repeat(40)))).toHaveLength(BOSS_NAME_MAX)
    expect(cleanBossName(42)).toBe('')
    const prefs = createBossPreferences(memory(JSON.stringify({ enabled: 'yes', name: 7, look: 'gold' })))
    expect(prefs.getSnapshot()).toEqual({ enabled: false, name: '', look: BOSS_LOOKS[0] })
  })
  it('survives unreadable data', () => {
    const warn = vi.fn()
    expect(createBossPreferences(memory('{oops'), warn).getSnapshot().enabled).toBe(false)
    expect(warn).toHaveBeenCalledTimes(1)
  })
  it('lasts for the session when storage is blocked', () => {
    const warn = vi.fn()
    const prefs = createBossPreferences({
      getItem() { throw new Error('denied') },
      setItem() { throw new Error('denied') },
    }, warn)
    prefs.update({ enabled: true, name: 'Ann' })
    expect(prefs.getSnapshot()).toMatchObject({ enabled: true, name: 'Ann' })
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

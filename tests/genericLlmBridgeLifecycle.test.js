import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRequire } from 'node:module'
import { EventEmitter } from 'node:events'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const http = require('http')
const os = require('os')
const bridgePath = path.resolve('public/hooks/generic-llm-bridge.js')

describe('generic bridge idle/done lifecycle', () => {
  let posts
  let home
  let bridge

  beforeEach(() => {
    home = mkdtempSync(path.join(os.tmpdir(), 'avo-bridge-home-'))
    mkdirSync(path.join(home, '.claude'))
    vi.useFakeTimers()
    vi.spyOn(os, 'homedir').mockReturnValue(home)
    posts = []
    vi.spyOn(http, 'request').mockImplementation(() => Object.assign(new EventEmitter(), {
      setTimeout() {}, end() {}, destroy() {},
      write(body) { posts.push(JSON.parse(body).agents.map(a => `${a.role}:${a.status}`)) },
    }))
    delete require.cache[bridgePath]
    bridge = require(bridgePath)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const edit = name => bridge.onFileChange(path.join(home, name), 5174, 'generic', home)

  it('reports an edit made between the idle post and the done post', () => {
    edit('a.js')
    vi.advanceTimersByTime(15_500)
    expect(posts.at(-1)).toEqual(['dev:idle'])
    edit('b.js')
    vi.advanceTimersByTime(2_500)
    expect(posts.at(-1)).toEqual(['dev:working'])
    expect(posts).not.toContainEqual(['dev:done'])
  })

  it('forgets finished roles even while a Claude session suppresses posting', () => {
    edit('notes.md')
    writeFileSync(path.join(home, '.claude', 'office-status-x.json'),
      JSON.stringify({ source: 'claude-cli', _seq: String(Date.now() + 10_000) }))
    vi.advanceTimersByTime(20_000)
    vi.advanceTimersByTime(60_000)
    edit('b.js')
    vi.advanceTimersByTime(2_500)
    expect(posts).toEqual([['dev:working']])
  })
})

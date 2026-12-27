// spec_ref: docs/specs/office-chat.md AC6, AC13, AC15, AC16, AC18
import { describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'

describe('chat host', () => {
  it('passes the cases it shares with the Rust host', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await import('../scripts/office-chat-check.mjs') // throws on the first difference
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Chat checks passed/))
    log.mockRestore()
  })
  it('logs nothing and uses no shell, in either host', () => {
    const node = fs.readFileSync('scripts/office-chat.mjs', 'utf8') + fs.readFileSync('scripts/office-window.mjs', 'utf8').split('if (test) {')[0]
    const rust = fs.readFileSync('src-tauri/src/chat.rs', 'utf8').split('#[cfg(test)]')[0]
    expect(node).not.toMatch(/console\.|shell:|\bexec\(/)
    expect(rust).not.toMatch(/print(ln)?!|cmd\.exe|powershell|std::fs/)
  })
})

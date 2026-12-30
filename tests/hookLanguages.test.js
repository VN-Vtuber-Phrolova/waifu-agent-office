/**
 * Hook label languages (docs/specs/language-setting.md AC10, ADR-016).
 *
 * `setup` copies a hook file alone, so each hook keeps its own texts. These tests compare them
 * with src/utils/languages.json. A hook reads ~/.claude/office-lang when it is loaded, so every
 * language runs in its own child process with a temporary home folder.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import LANGUAGES from '../src/utils/languages.json'

const CODES = LANGUAGES.map(l => l.code)
const HAN = /\p{Script=Han}/u
const CLAUDE_HOOK = path.resolve('public/hooks/office-status-hook.js')
const BRIDGE = path.resolve('public/hooks/generic-llm-bridge.js')
// Texts without words are the same in every language.
const NEUTRAL = /^(cmd git|tool (Bash|Agent|TodoWrite|WebFetch|WebSearch|NotebookEdit|EnterPlanMode|ExitPlanMode) with context|skill unknown)/

// Runs in the child process: returns every label of the Claude hook as { name: text }.
function collectClaude(hookPath) {
  const fs = require('fs')
  const os = require('os')
  const path = require('path')
  process.env.OFFICE_STATUS_FILE = path.join(os.homedir(), 'status.json')
  const hook = require(hookPath)
  const file = process.env.OFFICE_STATUS_FILE
  const out = {}
  const commands = {
    git: 'git status', fetch: 'curl http://x', ops: 'docker ps', program: 'node x.js', list: 'ls -la',
    move: 'mv a b', test: 'vitest run', build: 'vite build', deps: 'npm ci', script: 'npm run lint', other: 'frobnicate',
  }
  for (const [k, c] of Object.entries(commands)) out['cmd ' + k] = hook.bashVibeLabel(c)
  out['todo count'] = hook.extractContext('TodoWrite', { todos: [1, 2] })
  const tools = ['Edit', 'Write', 'Read', 'Glob', 'Grep', 'Bash', 'Agent', 'WebFetch', 'WebSearch',
    'NotebookEdit', 'TodoWrite', 'EnterPlanMode', 'ExitPlanMode', 'AskUserQuestion', 'Unknown']
  const skills = ['plan', 'spec', 'review', 'test', 'code', 'debug', 'deploy', 'research', 'architect', 'audit', 'unknown']

  const send = event => hook.processEvent(event)
  const label = role => JSON.parse(fs.readFileSync(file, 'utf-8')).agents.find(a => a.role === role).label
  const fresh = () => fs.rmSync(file, { force: true })
  const edit = { tool_name: 'Edit', tool_input: { file_path: 'App.jsx' } }
  const pre = { hook_event_name: 'PreToolUse', ...edit }

  // Four fixed values reach every item of the 2, 3 and 4 item lists.
  for (const r of [0, 0.3, 0.6, 0.9]) {
    Math.random = () => r
    for (const t of tools) {
      out[`tool ${t} ${r}`] = hook.toolLabel(t, null, false)
      if (t !== 'Unknown') out[`tool ${t} with context`] = hook.toolLabel(t, 'App.jsx', false)
    }
    out['done ' + r] = hook.toolLabel('Edit', null, true)
    out['done with context ' + r] = hook.toolLabel('Edit', 'App.jsx', true)
    out['skill done ' + r] = hook.skillLabel('plan', true)
    fresh(); send({ hook_event_name: 'UserPromptSubmit' }); out['thinking ' + r] = label('pm')
    fresh(); send(pre); send({ hook_event_name: 'Stop' }); out['stop ' + r] = label('dev')
  }
  for (const s of skills) out['skill ' + s] = hook.skillLabel(s, false)

  const cases = {
    failed: { hook_event_name: 'PostToolUse', ...edit, is_error: true },
    approval: { hook_event_name: 'PermissionRequest', ...edit },
    interrupted: { hook_event_name: 'PostToolUseFailure', ...edit, is_interrupt: true },
    'tool failed': { hook_event_name: 'PostToolUseFailure', ...edit },
    denied: { hook_event_name: 'PermissionDenied', ...edit },
    'rate limit': { hook_event_name: 'StopFailure', error: 'rate_limit' },
    'auth failed': { hook_event_name: 'StopFailure', error: 'authentication_failed' },
    blocked: { hook_event_name: 'StopFailure', error: 'other' },
  }
  for (const [k, event] of Object.entries(cases)) { fresh(); send(pre); send(event); out[k] = label('dev') }
  const start = id => send({ hook_event_name: 'UserPromptSubmit', session_id: id })
  fresh(); start('a'); send({ ...pre, session_id: 'a' }); start('b'); out['session changed'] = label('dev')
  fresh(); start('a'); send({ hook_event_name: 'SessionEnd', session_id: 'a' }); out['session ended'] = label('pm')
  fs.writeSync(1, JSON.stringify(out))
}

function collectBridge(hookPath) {
  const bridge = require(hookPath)
  const out = { editing: bridge.workingLabel(''), idle: bridge.IDLE_LABEL }
  for (const r of [0, 0.9]) { Math.random = () => r; out['done ' + r] = bridge.doneLabel() }
  require('fs').writeSync(1, JSON.stringify(out))
}

let home
beforeAll(() => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'avo-hook-lang-')); fs.mkdirSync(path.join(home, '.claude')) })
afterAll(() => { fs.rmSync(home, { recursive: true, force: true }) })

function labels(collect, hookPath, lang) {
  fs.writeFileSync(path.join(home, '.claude', 'office-lang'), lang)
  const r = spawnSync(process.execPath, ['-e', `(${collect})(process.argv[1])`, hookPath], {
    cwd: home, input: '', encoding: 'utf-8', env: { ...process.env, HOME: home, USERPROFILE: home },
  })
  expect(r.stdout, r.stderr).not.toBe('')
  return JSON.parse(r.stdout)
}

describe.each([['office-status-hook.js', collectClaude, CLAUDE_HOOK], ['generic-llm-bridge.js', collectBridge, BRIDGE]])('%s', (_name, collect, hookPath) => {
  const byLang = {}
  beforeAll(() => { for (const code of CODES) byLang[code] = labels(collect, hookPath, code) }, 60_000)

  it('knows exactly the languages in languages.json', async () => {
    const { HOOK_LANGS } = (await import(hookPath)).default
    expect([...HOOK_LANGS].sort()).toEqual([...CODES].sort())
  })

  it('gives every label a text of its own in every language', () => {
    for (const code of CODES.filter(c => c !== 'en')) {
      const same = Object.keys(byLang.en).filter(k => !NEUTRAL.test(k) && byLang[code][k] === byLang.en[k])
      expect(same, `${code} labels that fall back to English`).toEqual([])
    }
  })

  it('has Chinese text only in zh-TW, stored as NFC', () => {
    for (const code of CODES) for (const [k, v] of Object.entries(byLang[code])) {
      expect(typeof v, `${code} ${k}`).toBe('string')
      expect(v.normalize('NFC')).toBe(v)
      if (code !== 'zh-TW') expect(HAN.test(v), `${code} ${k}: ${v}`).toBe(false)
    }
  })

  it.each(['xx', 'constructor', '__proto__', ''])('gives English for %j in office-lang', lang => {
    expect(labels(collect, hookPath, lang)).toEqual(byLang.en)
  }, 30_000)
})

describe('Vietnamese labels of office-status-hook.js', () => {
  it('read well around a command noun and a file name', () => {
    const vi = labels(collectClaude, CLAUDE_HOOK, 'vi')
    expect(vi['tool Edit with context']).toBe('✏️ Sửa App.jsx')
    expect(vi['tool Bash 0']).toBe('⚡ Chạy lệnh')
    expect(vi['done with context 0']).toBe('✅ App.jsx xong')
    expect(vi.failed).toBe('❌ App.jsx lỗi')
    expect(vi.approval).toBe('⏳ Chờ bạn duyệt')
  }, 30_000)
})

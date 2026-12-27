// Runs the cases shared with src-tauri/src/chat.rs. Orca is replaced by recorded output: no command starts.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { answerChat, createChat } from './office-chat.mjs'

const dir = new URL('../tests/fixtures/orca-chat/', import.meta.url)
const load = (name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'))
const { replies, cases } = load('cases.json')

function reply(name) {
  if (name === 'not started') return null
  if (name === 'timeout') return { code: null, stdout: '' }
  const { exitCode, stdout } = replies[name] ?? load(name)
  return { code: exitCode, stdout: typeof stdout === 'string' ? stdout : JSON.stringify(stdout) }
}

for (const item of cases) {
  const queue = [...item.replies]
  const ran = []
  const chat = createChat(async (args, timeout) => {
    assert.ok(timeout > 0 && queue.length, `${item.name}: unexpected command`)
    ran.push(args)
    return reply(queue.shift())
  })
  const text = item.repeat ? item.repeat[0].repeat(item.repeat[1]) : item.text
  assert.deepEqual(await chat[item.call](item.session, text), item.expect, item.name)
  assert.equal(queue.length, 0, item.name)
  if (item.ran) assert.deepEqual(ran, item.ran, item.name)
  for (const args of ran) for (const flag of ['--interrupt', '--now', '--retry-request']) assert.ok(!args.includes(flag), item.name)
}

// The page's requests: only the two calls, only by POST, and odd input is refused without a command.
const calls = []
const fake = { send: async (...a) => { calls.push(a); return { result: 'invalid' } }, read: async (...a) => { calls.push(a); return { ok: false } } }
assert.deepEqual(await answerChat(fake, 'POST', '/chat/send', '{"session":"s","text":"t"}'), { result: 'invalid' })
assert.deepEqual(await answerChat(fake, 'POST', '/chat/read', '{"session":"s"}'), { ok: false })
assert.deepEqual(calls, [['s', 't'], ['s']])
for (const [method, path] of [['GET', '/chat/send'], ['POST', '/chat/list'], ['POST', '/live']]) assert.equal(await answerChat(fake, method, path, '{}'), null)
const none = createChat(() => assert.fail('no command may run'))
for (const body of [null, '', 'x', 'null', '[]', '{"session":{},"text":[]}']) {
  assert.deepEqual(await answerChat(none, 'POST', '/chat/send', body), { result: 'invalid' })
  assert.equal((await answerChat(none, 'POST', '/chat/read', body)).ok, false)
}
console.log(`Chat checks passed (${cases.length} shared cases)`)

// Sends the user's message to one agent and reads its conversation, through Orca (ADR-015).
// `src-tauri/src/chat.rs` follows the same rules; both are tested with tests/fixtures/orca-chat/cases.json.
// Nothing here is logged: the text is private, and Orca's errors can contain paths.
import { execFile } from 'node:child_process'
import { busy, chatSession, orcaPath } from './live-office.mjs'
import { messageProblem, messageText } from '../src/systems/chatText.mjs'

const SESSION = /^[a-z0-9-]{1,24}-[0-9a-f]{16}$/
const NO_READ = { ok: false, state: null, busy: false, entries: [], limited: false, last: null }

// Runs Orca without a shell. Resolves to null when it could not start, else to { code, stdout }, where
// `code` is null when the outcome is unknown (time or output limit).
export function runOrca(args, timeout) {
  return new Promise((resolve) => {
    try {
      const child = execFile(orcaPath(), args, { timeout, windowsHide: true, maxBuffer: 8388608 }, (error, stdout) => {
        if (error && child.pid === undefined) resolve(null)
        else resolve({ code: !error ? 0 : typeof error.code === 'number' ? error.code : null, stdout })
      })
    } catch { resolve(null) }
  })
}

const parse = (reply) => {
  if (!reply || reply.code === null) return null
  try { return JSON.parse(reply.stdout) } catch { return null }
}
const listed = (reply, field) => {
  const result = reply?.code === 0 ? parse(reply)?.result : null
  return Array.isArray(result?.[field]) ? { rows: result[field], complete: !result.truncated } : null
}
const orcaId = (id) => 'orca_session_id:' + String(id).replace(/^orca_session_id:/, '')

function sendResult(reply) {
  if (!reply) return 'unavailable' // the process never started
  const answer = parse(reply)
  if (reply.code === 0 && answer?.ok === true) {
    const sent = answer.result?.send ?? answer.result
    if (sent?.accepted !== true) return 'unknown'
    return Array.isArray(sent.prompt?.stages) && sent.prompt.stages.includes('turn_started') ? 'started' : 'accepted'
  }
  const error = answer?.ok === false ? answer.error : null
  if (typeof error?.code !== 'string' || error.data?.effectsApplied === true) return 'unknown'
  if (error.code === 'agent_prompt_blocked') return 'blocked'
  if (error.code === 'terminal_handle_stale') return 'closed'
  if (error.code === 'agent_unknown') return 'not_found'
  return error.data?.effectsApplied === false ? 'refused' : 'unknown'
}

export function createChat(run = runOrca) {
  const listAgents = async () => listed(await run(['agent', 'list', '--json'], 5000), 'agents')

  async function send(session, raw) {
    if (typeof session !== 'string' || !SESSION.test(session) || typeof raw !== 'string' || messageProblem(raw)) return 'invalid'
    const agents = await listAgents()
    if (!agents) return 'unavailable'
    const rows = agents.rows.filter((row) => chatSession(row) === session)
    if (!rows.length) return agents.complete ? 'not_found' : 'unavailable'
    const text = '--text=' + messageText(raw) // one argument, so a leading "-" stays text
    if (rows[0].kind === 'chat') {
      return sendResult(await run(['agent', 'send', '--id', orcaId(rows[0].orcaSessionId), text, '--json'], 20000))
    }
    if (rows[0].kind !== 'terminal') return 'refused'
    const terminals = listed(await run(['terminal', 'list', '--json'], 5000), 'terminals')
    if (!terminals) return 'unavailable'
    const live = terminals.rows.filter((pane) => pane?.verdict === 'live' && pane.connected === true && pane.writable === true
      && rows.some((row) => row.paneKey === `${pane.tabId}:${pane.leafId}`))
    // Two matches would mean guessing which agent gets the message.
    if (live.length !== 1) return live.length || terminals.complete ? 'closed' : 'unavailable'
    const handle = live[0].handle
    if (typeof handle !== 'string' || !/^\w[\w-]*$/.test(handle)) return 'closed'
    return sendResult(await run(
      ['terminal', 'send', '--terminal', handle, text, '--enter', '--wait-submit', '3', '--json'], 20000,
    ))
  }

  async function read(session) {
    if (typeof session !== 'string' || !SESSION.test(session)) return NO_READ
    const row = (await listAgents())?.rows.find((a) => chatSession(a) === session)
    if (!row) return NO_READ
    const reply = await run(['agent', 'read', '--id', orcaId(row.orcaSessionId), '--limit', '100', '--json'], 10000)
    const result = listed(reply, 'entries') && parse(reply).result
    if (!result) return NO_READ
    return {
      ok: true,
      state: typeof result.state === 'string' ? result.state : null,
      busy: busy(row.state),
      entries: result.entries
        .filter((e) => e?.kind === 'message' && ['user', 'assistant'].includes(e.role) && typeof e.text === 'string' && e.text.trim())
        .map(({ role, text }) => ({ role, text })),
      limited: result.limited === true,
      last: typeof row.lastAssistantMessage === 'string' && row.lastAssistantMessage.trim() ? row.lastAssistantMessage : null,
    }
  }

  return { send: async (session, text) => ({ result: await send(session, text) }), read }
}

// Answers the page's two chat requests. Returns null for anything else.
export async function answerChat(chat, method, pathname, body) {
  if (method !== 'POST' || !['/chat/send', '/chat/read'].includes(pathname)) return null
  let input
  try { input = JSON.parse(body) } catch { /* the checks below refuse undefined */ }
  return pathname === '/chat/send' ? chat.send(input?.session, input?.text) : chat.read(input?.session)
}

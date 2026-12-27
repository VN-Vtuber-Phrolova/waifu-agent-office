import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readdir, readFile, lstat } from 'node:fs/promises'

const vendorOf = value => String(value || 'agent').toLowerCase().replace(/-cli$/, '').replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'agent'
export const busy = status => ['working', 'planning', 'running', 'testing'].includes(status)

// The only name a session has outside this process: a hash, so the UI never holds an Orca ID.
const hashed = (vendor, key) => vendor + '-' + createHash('sha256').update(key).digest('hex').slice(0, 16)
const rowKey = (a, id) => JSON.stringify([a.hostId, id])
// The same name for one row of `orca agent list`, for chat. Only rows with a session ID can chat.
export const chatSession = a => a?.orcaSessionId ? hashed(vendorOf(a.agent), rowKey(a, a.orcaSessionId)) : null
export const orcaPath = () => join(process.env.LOCALAPPDATA, 'Programs/orca/resources/bin/orca.exe')

export function snapshot(result, hooks, now = Date.now()) {
  const complete = Array.isArray(result?.agents) && !result.truncated
  const vendors = new Set()
  const rows = new Map()
  function add(vendor, key, chat = false) {
    const session = hashed(vendor, key)
    rows.set(session, { agentId: session + '~dev', session, vendor, label: vendor, status: 'working', chat })
  }
  for (const a of complete ? result.agents : []) {
    const vendor = vendorOf(a?.agent)
    const id = a?.orcaSessionId || a?.paneKey
    if (!id) continue
    vendors.add(vendor)
    if (busy(a.state)) add(vendor, rowKey(a, id), Boolean(a.orcaSessionId))
  }
  for (const { name, data } of hooks) {
    const age = now - Number(data?._seq)
    if (!(age >= -5000 && age < 300000) || !Array.isArray(data.agents)) continue
    const vendor = vendorOf(data.source)
    const key = String(data.sessionId || name)
    if (!vendors.has(vendor) && data.agents.some(a => busy(a?.status))) add(vendor, 'hook:' + key)
    for (const h of Array.isArray(data.helpers) ? data.helpers : []) {
      if (typeof h?.id === 'string' && h.id && (!h.status || busy(h.status))) add(vendor, 'helper:' + key + ':' + h.id)
    }
  }
  return { mode: complete ? 'Orca + hooks' : 'Hooks only', agents: [...rows.values()] }
}

async function hooks() {
  const dir = join(homedir(), '.claude')
  const files = []
  for (const name of await readdir(dir).catch(() => [])) {
    if (!/^office-status(?:-[\w.-]+)?\.json$/.test(name)) continue
    try {
      const path = join(dir, name)
      const info = await lstat(path)
      if (!info.isFile() || info.size > 1048576 || Date.now() - info.mtimeMs > 300000) continue
      files.push({ name, data: JSON.parse(await readFile(path, 'utf8')) })
    } catch { /* A writer may be replacing this file. Retry next poll. */ }
  }
  return files
}

export async function readOffice() {
  const orca = promisify(execFile)(orcaPath(), ['agent', 'list', '--json'], {
    timeout: 5000, windowsHide: true, maxBuffer: 8388608,
  }).then(({ stdout }) => JSON.parse(stdout).result).catch(() => null)
  const [result, files] = await Promise.all([orca, hooks()])
  return snapshot(result, files)
}

import { createNamer } from './agentNames.mjs'

const localNames = import.meta.glob('../config/agentNames.local.json', { eager: true, import: 'default' })
const nameAgents = createNamer(Math.random, localNames['../config/agentNames.local.json'])

export const liveReader = import.meta.env.MODE === 'desktop' && (
  window.readOfficeSnapshot || (window.__TAURI__?.core && (async () =>
    JSON.parse(await window.__TAURI__.core.invoke('office_snapshot'))))
)

// Only a successful read may report who is active (docs/specs/desktop/plan.md). A failed read keeps
// the last known agents until their own store expiry, so an outage neither empties the room at once
// nor leaves characters behind forever. The web expiry sweep does not run on desktop.
function dropExpired(store, now = Date.now()) {
  for (const [id, entry] of Object.entries(store.getState().externalStatus)) {
    if (entry.expiresAt && now > entry.expiresAt) store.getState().clearExternalStatus(id)
  }
}

export function trackOffice(store, read = liveReader) {
  let stopped = false
  let timer
  let reading = false
  let reported = new Map()

  function apply(result) {
    const current = store.getState().externalStatus
    // The desktop source repeats the full list on every poll. An unchanged 'working' row is not a
    // new event, so it must not undo idleGapInfer's 'thinking' (that would log a fresh "started
    // working" entry each time). Re-send the inferred status to renew only its expiry.
    const rows = result.agents.map((agent) => (
      agent.status === 'working' && reported.get(agent.agentId) === 'working'
        && current[agent.agentId]?.status === 'thinking'
        ? { ...agent, status: 'thinking' }
        : agent
    ))
    store.getState().applyExternalStatus(nameAgents(rows), {
      source: 'multi-session', integrationSource: 'multi-session', statusSource: 'external',
    })
    reported = new Map(result.agents.map((agent) => [agent.agentId, agent.status]))
    document.title = 'Waifu Agent Office · ' + result.agents.length + ' active · ' + result.mode
  }

  async function poll() {
    let result = null
    reading = true
    try {
      result = await read()
    } catch { /* handled below as an unavailable source */ }
    reading = false
    if (stopped) return
    // A malformed snapshot is a failed read too: applying it would throw and end the poll loop.
    const ok = Array.isArray(result?.agents) && result.agents.every((a) => typeof a?.agentId === 'string')
    if (ok) {
      apply(result)
    } else {
      dropExpired(store)
      document.title = 'Waifu Agent Office · Unavailable'
    }
    store.getState().markIntegrationProbe({ ok })
    timer = setTimeout(poll, 3000)
  }
  // A hidden page is slowed to about one poll a minute, so its list can be old when it comes back.
  function onVisible() {
    if (stopped || reading || document.visibilityState !== 'visible') return
    clearTimeout(timer)
    document.title = 'Waifu Agent Office · Updating'
    poll()
  }
  document.addEventListener?.('visibilitychange', onVisible)
  poll()
  return () => {
    stopped = true
    clearTimeout(timer)
    document.removeEventListener?.('visibilitychange', onVisible)
  }
}

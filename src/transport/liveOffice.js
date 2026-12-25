import { createNamer } from './agentNames.mjs'

const localNames = import.meta.glob('../config/agentNames.local.json', { eager: true, import: 'default' })
const nameAgents = createNamer(Math.random, localNames['../config/agentNames.local.json'])

export const liveReader = import.meta.env.MODE === 'desktop' && (
  window.readOfficeSnapshot || (window.__TAURI__?.core && (async () =>
    JSON.parse(await window.__TAURI__.core.invoke('office_snapshot'))))
)

export function trackOffice(store) {
  let stopped = false
  let timer
  async function poll() {
    let result
    try {
      result = await liveReader()
    } catch {
      result = { mode: 'Unavailable', agents: [] }
    }
    if (stopped) return
    store.getState().applyExternalStatus(nameAgents(result.agents), {
      source: 'multi-session', integrationSource: 'multi-session', statusSource: 'external',
    })
    document.title = 'Waifu Agent Office · ' + result.agents.length + ' active · ' + result.mode
    timer = setTimeout(poll, 3000)
  }
  poll()
  return () => { stopped = true; clearTimeout(timer) }
}

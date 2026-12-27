import example from '../config/agentNames.example.json' with { type: 'json' }

export function createNamer(random = Math.random, custom = []) {
  const unique = Array.isArray(custom)
    ? [...new Set(custom.filter(n => typeof n === 'string').map(n => n.trim()).filter(Boolean))]
    : []
  const names = unique.length ? unique : example
  const assigned = new Map()
  return agents => {
    // Reserve returning sessions before assigning newcomers, regardless of list order.
    const used = new Set()
    const active = new Set(agents.map(a => a.agentId))
    for (const id of active) {
      const name = assigned.get(id)
      if (!name || used.has(name)) assigned.delete(id)
      else used.add(name)
    }
    const rows = agents.map(agent => {
      let displayName = assigned.get(agent.agentId)
      if (!displayName) {
        let available = []
        for (let i = 1; !available.length; i++) {
          available = names.map(n => i === 1 ? n : n + ' ' + i).filter(n => !used.has(n))
        }
        displayName = available[Math.floor(random() * available.length)]
        used.add(displayName)
        assigned.set(agent.agentId, displayName)
      }
      return { ...agent, displayName }
    })
    for (const id of assigned.keys()) {
      if (assigned.size <= 512) break
      if (!active.has(id)) assigned.delete(id)
    }
    return rows
  }
}

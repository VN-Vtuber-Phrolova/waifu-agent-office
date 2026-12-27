import assert from 'node:assert/strict'
import { snapshot } from './live-office.mjs'
const now = Date.now()
const agent = { agent: 'claude', orcaSessionId: 'a', state: 'working' }
const hook = { name: 'a', data: { source: 'claude-cli', _seq: now, agents: [{ status: 'working' }] } }
const agents = [agent, agent, { ...agent, orcaSessionId: 'b' }, { ...agent, orcaSessionId: 'c', state: 'waiting' },
  { ...agent, orcaSessionId: 'd', state: 'done' }]
assert.equal(snapshot({ agents }, [hook]).agents.length, 2)
assert.equal(snapshot(null, [hook]).agents.length, 1)
assert.equal(snapshot(null, [hook], now + 300000).agents.length, 0)
assert.equal(snapshot({ agents, truncated: true }, [hook]).agents.length, 1)
assert.equal(snapshot({ agents }, [{ ...hook, data: { ...hook.data, source: 'harness' } }]).agents.length, 3)
assert.equal(snapshot({ agents: [] }, []).agents.length, 0)
console.log('Snapshot checks passed')
import { createNamer } from '../src/transport/agentNames.mjs'
const nameAgents = createNamer(() => 0)
const many = Array.from({ length: 25 }, (_, agentId) => ({ agentId }))
const first = nameAgents(many).map(a => a.displayName)
assert.equal(new Set(first).size, 25)
assert.equal(first[4], 'Alex 2')
nameAgents([])
assert.deepEqual(nameAgents(many.reverse()).map(a => a.displayName), first.reverse())
assert.equal(createNamer(() => 0.999)(many)[0].displayName, 'Drew')
console.log('Name checks passed')
assert.equal(createNamer(() => 0, [' ', 'Sky', 'Sky'])(many)[1].displayName, 'Sky 2')
assert.equal(createNamer(() => 0, [])(many)[0].displayName, 'Alex')

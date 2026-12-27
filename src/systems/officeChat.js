// What the chat box shows and what it waits for (docs/specs/office-chat.md). No DOM and no text for
// people: `note` and `lines` hold keys that OfficeChat.jsx translates. Everything stays in memory.
import { CHAT_BUILT_IN, chatHost } from '../transport/chatHost.js'
import { findAnswer, latestMessage, watchFor } from './chatReply.js'
import { messageProblem, messageText } from './chatText.mjs'

const POLL_OPEN = 3000
const POLL_CLOSED = 10000
const GIVE_UP = 30 * 60 * 1000
const DELIVERED = ['started', 'accepted']
const NOT_SENT = ['blocked', 'closed', 'not_found', 'refused', 'invalid', 'unavailable', 'unknown']

const CLOSED = { target: null, view: 'menu', note: null, lines: null }

export function createOfficeChat(host) {
  // target: { id, session, name, title, vendor, chat }
  // view: menu | talk | busy | lines | failed
  // pending: { target, status: sending | waiting | stopped | replied | failed, lines, note }, at most one
  // turn: counts the sets of lines shown, so that the box starts each one at its first page
  let state = { ...CLOSED, turn: 0, drafts: {}, pending: null }
  let watch = null
  let since = 0
  let timer = null
  const listeners = new Set()

  const set = (patch) => {
    state = { ...state, ...patch }
    listeners.forEach((listener) => listener())
  }
  const canChat = () => Boolean(host && state.target?.chat)
  const isMine = () => Boolean(state.pending) && state.target?.id === state.pending.target.id
  const read = (session) => Promise.resolve().then(() => host.read(session))
    .then((reply) => (reply?.ok && Array.isArray(reply.entries) ? reply : null), () => null)

  const showLines = (lines) => set({ view: 'lines', lines, turn: state.turn + 1 })

  // What the box shows when nothing else is going on.
  function home() {
    const { pending } = state
    if (!canChat()) return set({ view: 'menu', note: { key: host ? 'notManaged' : 'noHost' } })
    if (!isMine()) {
      const busy = pending?.status === 'sending' || pending?.status === 'waiting'
      return set({ view: 'menu', note: busy ? { key: 'oneAtATime', other: pending.target.name } : { key: 'status' } })
    }
    if (pending.status === 'sending') return set({ view: 'busy', note: { key: 'sending' } })
    if (pending.status === 'replied') return showLines(pending.lines)
    if (pending.status === 'failed') return set({ view: 'failed', note: pending.note, pending: null })
    return set({ view: 'menu', note: pending.note })
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(poll, isMine() ? POLL_OPEN : POLL_CLOSED)
  }

  async function poll() {
    if (!CHAT_BUILT_IN) return
    const mine = watch
    const found = findAnswer(mine, await read(state.pending.target.session))
    if (watch !== mine) return // stopped, or replaced, during the read
    watch = found.watch
    const { status, text, cut, unconfirmed } = found.now
    if (status === 'waiting') {
      if (Date.now() - since < GIVE_UP) return schedule()
      settle({ status: 'stopped', note: { key: 'stopped' }, watch: found.watch })
    } else {
      settle({
        status: 'replied',
        lines: [
          status === 'unclear' && { key: 'unclear' }, { text }, cut && { key: 'cut' }, unconfirmed && { key: 'unconfirmed' },
        ].filter(Boolean),
      })
    }
  }

  function settle(patch) {
    watch = null
    set({ pending: { ...state.pending, ...patch } })
    if (isMine() && state.view === 'menu') home()
  }

  async function lastMessage() {
    if (!CHAT_BUILT_IN) return
    const { target } = state
    const note = { key: 'reading' }
    set({ view: 'busy', note })
    const reply = await read(target.session)
    if (state.note !== note) return // the box was closed or shows something else
    const latest = reply && latestMessage(reply)
    if (latest) showLines([{ text: latest.text }, latest.cut && { key: 'cut' }].filter(Boolean))
    else set({ view: 'menu', note: { key: reply ? 'noMessage' : 'readFailed' } })
  }

  const actions = {
    talk: () => set({ view: 'talk' }),
    edit: () => set({ view: 'talk' }),
    last: lastMessage,
    status: () => set({ view: 'menu', note: { key: 'status', full: true } }),
    leave: () => set(CLOSED),
    stop() {
      clearTimeout(timer)
      watch = null
      set({ pending: null })
      home()
    },
    again() {
      since = Date.now()
      watch = state.pending.watch
      set({ pending: { ...state.pending, status: 'waiting', note: { key: 'waiting' } } })
      home()
      poll()
    },
  }

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    // Starts no Orca command: only a later choice does.
    open(target) {
      if (state.target) return
      set({ target })
      home()
      if (isMine() && state.pending.status === 'waiting' && watch) schedule()
    },
    // The options of the menu, in order.
    options() {
      const { view, pending } = state
      if (view === 'failed') return ['edit', 'leave']
      if (!canChat()) return ['status', 'leave']
      const rest = ['last', 'status', 'leave']
      if (pending?.status === 'waiting') return isMine() ? ['stop', ...rest] : rest
      if (pending?.status === 'sending') return rest
      return isMine() && pending.status === 'stopped' ? ['again', 'talk', ...rest] : ['talk', ...rest]
    },
    choose: (option) => actions[option](),
    back: home,
    setDraft: (text) => set({ drafts: { ...state.drafts, [state.target.id]: text } }),
    async send() {
      if (!CHAT_BUILT_IN) return
      const { target, view, drafts } = state
      if (view !== 'talk' || ['sending', 'waiting'].includes(state.pending?.status)) return
      const text = drafts[target.id] ?? ''
      const problem = messageProblem(text)
      if (problem) return set({ view: 'failed', note: { key: 'invalid', reason: problem } })
      const pending = { target, status: 'sending' }
      set({ view: 'busy', note: { key: 'sending' }, pending })
      const before = await read(target.session)
      const reply = await Promise.resolve().then(() => host.send(target.session, messageText(text))).catch(() => null)
      const result = [...DELIVERED, ...NOT_SENT].includes(reply?.result) ? reply.result : 'unknown'
      const shown = state.target?.id === target.id
      if (DELIVERED.includes(result)) {
        since = Date.now()
        watch = watchFor(messageText(text), before)
        set({ drafts: { ...state.drafts, [target.id]: '' }, pending: { ...pending, status: 'waiting', note: { key: result } } })
        schedule()
      } else {
        set({ pending: { ...pending, status: 'failed', note: { key: result } } })
      }
      if (shown) home()
    },
    // The user has read all lines.
    finish() {
      if (isMine() && state.lines === state.pending.lines) set({ pending: null })
      home()
    },
  }
}

export const officeChat = createOfficeChat(chatHost)

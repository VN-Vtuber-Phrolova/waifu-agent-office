// Finds the agent's answer to one message in what the host reads (docs/specs/office-chat.md,
// "Finding the answer"). Orca's entries have no ID or time, so everything is matched by text. Pure.

const HEAD = 200
const LAST_MAX = 8000
const CUT = /…\s*\(truncated\)\s*$/
const squash = (text) => text.replace(/\s+/g, ' ').trim()
const head = (text) => Array.from(squash(text)).slice(0, HEAD).join('')
const same = (a, b) => a.role === b.role && a.text === b.text

export const isCut = (text) => CUT.test(text) || text.length >= LAST_MAX

// How many entries of `old` have left the front of the tail by `now`, or -1 when all have. The tail only
// loses entries at the front and gains them at the end. Comparing the whole overlap, and not one entry,
// is what tells two identical messages apart. The newest old entry may still have been growing.
function entriesGone(old, now) {
  if (!old.length) return 0
  for (const known of [old, old.slice(0, -1)]) {
    for (let gone = 0; gone < known.length && known.length - gone >= Math.min(known.length, 3); gone++) {
      if (known.slice(gone).every((entry, i) => now[i] && same(entry, now[i]))) return gone
    }
  }
  return -1
}

// `before` is a read made just before sending. Without a good one, no answer is ever certain.
export function watchFor(text, before) {
  const entries = before?.ok ? before.entries : []
  return { needle: head(text), entries, from: entries.length, last: before?.ok ? before.last : null, sure: Boolean(before?.ok), found: false, answer: null }
}

// One more read. Returns the next watch and what is known now:
//   { status: 'waiting' }
//   { status: 'answer', text, cut, unconfirmed }   the answer; unconfirmed: Orca did not say the turn ended
//   { status: 'unclear', text, cut }               the agent's latest message, maybe not an answer
export function findAnswer(watch, read) {
  if (!read?.ok) return { watch, now: { status: 'waiting' } }
  const { entries, last } = read
  const next = { ...watch, entries }
  const gone = entriesGone(watch.entries, entries)
  // `from` is where the search starts: after the entries known before sending, then after the anchor.
  next.from = gone < 0 ? 0 : Math.max(0, watch.from - gone)
  if (!watch.found) {
    let anchor = entries.length - 1
    while (anchor >= next.from && !(entries[anchor].role === 'user' && squash(entries[anchor].text).includes(watch.needle))) anchor--
    if (anchor >= next.from) Object.assign(next, { found: true, from: anchor + 1 })
    else next.from = entries.length
  }
  if (next.found) {
    const tail = entries.slice(next.from)
    const end = tail.findIndex((entry) => entry.role === 'user')
    const turn = end < 0 ? tail : tail.slice(0, end)
    const answer = turn.findLast((entry) => entry.role === 'assistant')?.text ?? watch.answer
    next.answer = answer
    const ended = end >= 0 || read.state === 'done'
    if (answer !== null && (ended || (read.state === null && !read.busy))) {
      const text = CUT.test(answer) && last && squash(last).startsWith(head(answer.replace(CUT, ''))) ? last : answer
      return { watch: next, now: { status: next.sure ? 'answer' : 'unclear', text, cut: isCut(text), unconfirmed: !ended } }
    }
  }
  // The turn is over, but nothing can be tied to the message.
  if (!read.busy && read.state !== 'working' && last && last !== watch.last && (!next.found || next.answer === null)) {
    return { watch: next, now: { status: 'unclear', text: last, cut: isCut(last) } }
  }
  return { watch: next, now: { status: 'waiting' } }
}

// The agent's newest message, for "Last message", or null.
export function latestMessage(read) {
  const text = read.last ?? read.entries.findLast((entry) => entry.role === 'assistant')?.text
  return text ? { text, cut: isCut(text) } : null
}

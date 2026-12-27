// spec_ref: docs/specs/office-chat.md "Finding the answer", AC7
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import { findAnswer, isCut, latestMessage, watchFor } from '../src/systems/chatReply.js'

const u = (text) => ({ role: 'user', text })
const a = (text) => ({ role: 'assistant', text })
const read = (entries, over = {}) => ({ ok: true, state: 'done', busy: false, entries, limited: false, last: null, ...over })
const working = { state: 'working', busy: true }
const fixture = (name) => {
  const { result } = JSON.parse(fs.readFileSync(`tests/fixtures/orca-chat/${name}.json`, 'utf8')).stdout
  return read(result.entries.map(({ role, text }) => ({ role, text })), { state: result.state })
}
// Feeds reads one after another, as polling does, and returns what each one showed.
function follow(text, before, ...reads) {
  let watch = watchFor(text, before)
  return reads.map((next) => {
    const found = findAnswer(watch, next)
    watch = found.watch
    return found.now
  })
}
const answer = (text, over = {}) => ({ status: 'answer', text, cut: false, unconfirmed: false, ...over })
const waiting = { status: 'waiting' }

describe('finding the answer', () => {
  it('is the last assistant text of the turn, once the turn is done', () => {
    expect(follow('Do it', read([u('Hi'), a('Hello')]),
      read([u('Hi'), a('Hello')], working),
      read([u('Hi'), a('Hello'), u('Do it')], working),
      read([u('Hi'), a('Hello'), u('Do it'), a('Looking...')], working),
      read([u('Hi'), a('Hello'), u('Do it'), a('Looking...'), a('Done.')]),
    )).toEqual([waiting, waiting, waiting, answer('Done.')])
  })
  it('is final when another user message follows, even while the agent works on', () => {
    expect(follow('one', read([]), read([u('one'), a('ONE'), u('two')], working))).toEqual([answer('ONE')])
  })
  it('says so when Orca does not confirm the end of the turn', () => {
    const entries = [u('Do it'), a('Done.')]
    expect(follow('Do it', read([]), read(entries, { state: null, busy: true }), read(entries, { state: null })))
      .toEqual([waiting, answer('Done.', { unconfirmed: true })])
  })
  it('tells two identical messages in a row apart', () => {
    const once = [u('Again'), a('First')]
    expect(follow('Again', read(once), read(once), read([...once, u('Again')], working), read([...once, u('Again'), a('Second')])))
      .toEqual([waiting, waiting, answer('Second')])
    // Also when every entry looks the same.
    const same = [u('ping'), a('pong'), u('ping'), a('pong')]
    expect(follow('ping', read(same), read(same), read([...same, u('ping')], working), read([...same, u('ping'), a('pong')])))
      .toEqual([waiting, waiting, answer('pong')])
  })
  it('does not take an old identical message for the new one while an older answer is still growing', () => {
    expect(follow('Again', read([u('Again'), a('Fir')], working), read([u('Again'), a('First')], working))).toEqual([waiting])
  })
  it('keeps the anchor when it has left the tail', () => {
    const steps = Array.from({ length: 12 }, (_, i) => a(`step ${i}`))
    expect(follow('Go', read([u('x'), a('y')]),
      read([u('x'), a('y'), u('Go'), ...steps.slice(0, 2)], working),
      read(steps.slice(0, 8), working), // the tail moved on, and the anchor is gone
      read(steps.slice(4)),
    )).toEqual([waiting, waiting, answer('step 11')])
  })
  it('keeps the anchor when the whole tail was replaced between two reads', () => {
    expect(follow('Go', read([]), read([u('Go'), a('a')], working), read([a('m'), a('n'), a('o')]))).toEqual([waiting, answer('o')])
  })
  it('takes the newest match when the entries from before sending have left the tail', () => {
    expect(follow('Go', read([u('old'), a('older')]), read([u('Go'), a('first'), u('Go'), a('newest')]))).toEqual([answer('newest')])
  })
  it('finds a message that an unfinished terminal draft was joined to', () => {
    const all = fixture('read-draft-merged')
    const before = read(all.entries.slice(0, -2))
    expect(follow('Reply with exactly: THIRD', before, all)[0]).toMatchObject({ status: 'answer', text: 'THIRD' })
  })
  it('finds a long prompt that Orca cut, whatever its white space', () => {
    const all = fixture('read-truncated-prompt')
    const sent = all.entries.at(-2).text.replace(/\n… \(truncated\)$/, '').replace(/ /g, '  ') + ' and much more'
    expect(follow(sent, read(all.entries.slice(0, -2)), all)[0]).toMatchObject({ status: 'answer', text: 'LONGOK' })
  })
  it('shows the full text from the agent list when Orca cut the entry', () => {
    const all = fixture('read-truncated-answer')
    const cut = all.entries.at(-1).text
    const sent = all.entries.at(-2).text
    const before = read(all.entries.slice(0, -2))
    const full = cut.replace(/\n… \(truncated\)$/, '') + ' The end.'
    expect(follow(sent, before, { ...all, last: full })).toEqual([answer(full)])
    expect(follow(sent, before, { ...all, last: 'Something else' })).toEqual([answer(cut, { cut: true })])
    expect(follow(sent, before, all)).toEqual([answer(cut, { cut: true })])
  })
  it('does not replace a complete answer by a longer, later message', () => {
    expect(follow('Go', read([]), read([u('Go'), a('OK')], { last: 'OK, and here is another turn' }))).toEqual([answer('OK')])
  })
  it('is unclear when the agent finished, but nothing can be tied to the message', () => {
    const before = read([u('x'), a('y')], { last: 'y' })
    expect(follow('Go', before, read([u('x'), a('y')], { last: 'y' }), read([u('x'), a('y')], { last: 'new', ...working }), read([a('z')], { last: 'new' })))
      .toEqual([waiting, waiting, { status: 'unclear', text: 'new', cut: false }])
  })
  it('is unclear when a queued message was answered together with a later one', () => {
    expect(follow('mine', read([]), read([u('mine'), u('later'), a('both')], { last: 'both' })))
      .toEqual([{ status: 'unclear', text: 'both', cut: false }])
  })
  it('never calls an answer certain when the read before sending failed', () => {
    for (const before of [null, { ok: false }]) {
      expect(follow('Go', before, read([u('Go'), a('OK')]))[0]).toMatchObject({ status: 'unclear', text: 'OK' })
    }
  })
  it('waits through failed reads', () => {
    expect(follow('Go', read([]), null, { ok: false }, read([u('Go'), a('OK')]))).toEqual([waiting, waiting, answer('OK')])
  })
})

describe('the last message', () => {
  it('prefers the text of the agent list, which is longer', () => {
    expect(latestMessage(read([a('entry')], { last: 'list' }))).toEqual({ text: 'list', cut: false })
    expect(latestMessage(read([a('entry'), u('question')]))).toEqual({ text: 'entry', cut: false })
    expect(latestMessage(read([u('question')]))).toBe(null)
  })
  it('knows a cut text', () => {
    expect(isCut('abc\n… (truncated)')).toBe(true)
    expect(isCut('abc (truncated)')).toBe(false)
    expect(isCut('x'.repeat(8000))).toBe(true)
  })
})

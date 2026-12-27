// Text rules for chat, shared by the UI and the Node host. The Rust host repeats `messageText`.

export const MESSAGE_MAX = 8000
const PAGE_CHARS = 220
const PAGE_LINES = 6

export const countChars = (text) => Array.from(text).length

// What is really sent: "\n" line ends, no control characters except newline and tab, trimmed.
export const messageText = (raw) => String(raw ?? '').toWellFormed()
  .replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '').trim()

// Why a text cannot be sent, or null. A terminal agent may run "/" and "!" lines as commands.
export function messageProblem(raw) {
  const text = messageText(raw)
  if (!text) return 'empty'
  if (countChars(text) > MESSAGE_MAX) return 'long'
  return /^[/!]/.test(text) ? 'command' : null
}

// Splits a text into pages that fit the box: at a blank line, line, sentence or word, in that order of
// preference, and in the middle of a word only when there is nothing else.
export function pageText(text, max = PAGE_CHARS) {
  const pages = []
  let rest = Array.from(text.trim())
  while (rest.length) {
    let end = Math.min(max, rest.length)
    for (let i = 0, lines = 0; i < end; i++) if (rest[i] === '\n' && ++lines === PAGE_LINES) end = i
    if (end < rest.length && rest[end] !== '\n') {
      const chunk = rest.slice(0, end + 1).join('')
      const cut = [/\n(?=[^\n]*$)/, /[.!?…](?=\s[^.!?…]*$)|[。！？](?=[^。！？]*$)/, /\s(?=\S*$)/]
        .map((rule) => { const found = rule.exec(chunk); return found ? countChars(chunk.slice(0, found.index + 1)) : 0 })
        .find((at) => at > max * 0.4)
      if (cut) end = Math.min(end, cut)
    }
    const page = rest.slice(0, end).join('').trim()
    if (page) pages.push(page)
    rest = Array.from(rest.slice(end).join('').trimStart())
  }
  return pages
}

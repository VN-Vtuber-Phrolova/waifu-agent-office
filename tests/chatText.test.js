// spec_ref: docs/specs/office-chat.md "Sending" 3 and 4, AC5, AC8
import { describe, expect, it } from 'vitest'
import { countChars, messageProblem, messageText, pageText } from '../src/systems/chatText.mjs'

describe('message text', () => {
  it('normalizes line ends and drops control characters, but keeps tabs', () => {
    expect(messageText(' a\r\nb\rc\td\u0000\u001b\u0085 \n')).toBe('a\nb\nc\td')
    expect(messageText('\ud800x')).toBe('\ufffdx') // half a character would break the Rust call
    expect(messageText(undefined)).toBe('')
  })
  it('gives the reason why a text cannot be sent', () => {
    expect(messageProblem(' \n')).toBe('empty')
    expect(messageProblem('é'.repeat(8001))).toBe('long')
    expect(messageProblem('😀'.repeat(8000))).toBe(null)
    expect(messageProblem(' /clear')).toBe('command')
    expect(messageProblem('!dir')).toBe('command')
    expect(messageProblem('--interrupt "x" /clear')).toBe(null)
  })
})

describe('pages', () => {
  const words = (text) => text.replace(/\s+/g, '')
  it('keeps a short text whole and drops empty pages', () => {
    expect(pageText(' Hello. ')).toEqual(['Hello.'])
    expect(pageText(' \n ')).toEqual([])
  })
  it('breaks at a line, else a sentence, else a word, else anywhere', () => {
    expect(pageText('First line here\nSecond one here', 20)).toEqual(['First line here', 'Second one here'])
    expect(pageText('One two three. Four five six.', 20)).toEqual(['One two three.', 'Four five six.'])
    expect(pageText('alpha beta gamma delta', 13)).toEqual(['alpha beta', 'gamma delta'])
    expect(pageText('x'.repeat(25), 10)).toEqual(['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)])
    expect(pageText('一二三四五。六七八九十', 8)).toEqual(['一二三四五。', '六七八九十'])
  })
  it('loses no text, splits no character and holds few lines a page', () => {
    const texts = ['Mèo 🐈‍⬛ ngồi. '.repeat(90), Array.from({ length: 60 }, (_, i) => `  const a${i} = ${i}`).join('\n'), '😀'.repeat(700), 'a\n\n\n\nb '.repeat(80)]
    for (const text of texts) {
      const pages = pageText(text)
      expect(words(pages.join(''))).toBe(words(text))
      for (const page of pages) {
        expect(countChars(page)).toBeLessThanOrEqual(220)
        expect(page.split('\n').length).toBeLessThanOrEqual(6)
        expect(page.isWellFormed()).toBe(true)
      }
    }
  })
})

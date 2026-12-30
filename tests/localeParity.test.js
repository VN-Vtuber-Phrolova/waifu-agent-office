import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import LANGUAGES from '../src/utils/languages.json'

// The language list decides which files are checked, so a new language is covered once it is listed.
// A missing string shows in English, so it is only reported. The languages below must be complete.
const COMPLETE = ['vi']

const read = (code) => readFileSync(new URL(`../src/locales/${code}.json`, import.meta.url), 'utf8')
const isGroup = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const typeOf = (value) => (Array.isArray(value) ? 'array' : typeof value)

// { a: { b: 'x', c: ['y'] } } → Map { 'a.b' → 'x', 'a.c' → ['y'] }
const flatten = (group, prefix = '') => new Map(Object.entries(group).flatMap(([key, value]) => (
  isGroup(value) ? [...flatten(value, `${prefix}${key}.`)] : [[`${prefix}${key}`, value]])))

// A pool is drawn from at random and its lines are adapted freely, so only the pool as a whole is compared.
function placeholders(value) {
  const found = [value].flat().join(' ').match(/\{\w+\}/g) ?? []
  return (Array.isArray(value) ? [...new Set(found)] : found).sort()
}

function compare(english, translated) {
  const shared = [...translated].filter(([path]) => english.has(path))
  const sameType = ([path, value]) => typeOf(value) === typeOf(english.get(path))
    && [value].flat().every((line) => typeof line === 'string')
  return {
    missing: [...english.keys()].filter((path) => !translated.has(path)),
    unknown: [...translated.keys()].filter((path) => !english.has(path)),
    wrongType: shared.filter((entry) => !sameType(entry)).map(([path]) => path),
    wrongPlaceholders: shared
      .filter(([path, value]) => placeholders(value).join() !== placeholders(english.get(path)).join())
      .map(([path]) => path),
  }
}

const en = flatten(JSON.parse(read('en')))

describe('locale files match English', () => {
  for (const { code } of LANGUAGES) {
    describe(code, () => {
      const load = () => compare(en, flatten(JSON.parse(read(code))))

      it('has a file in Unicode NFC', () => {
        const text = read(code)
        expect(text === text.normalize('NFC')).toBe(true)
      })

      it('has no key that English does not have', () => {
        expect(load().unknown).toEqual([])
      })

      it('has text where English has text and a pool where English has a pool', () => {
        expect(load().wrongType).toEqual([])
      })

      it('keeps the placeholders', () => {
        expect(load().wrongPlaceholders).toEqual([])
      })

      it(COMPLETE.includes(code) ? 'has every key' : 'reports missing keys', () => {
        const { missing } = load()
        if (missing.length) console.warn(`[locale ${code}] ${missing.length} missing keys, shown in English:\n  ${missing.join('\n  ')}`)
        if (COMPLETE.includes(code)) expect(missing).toEqual([])
      })
    })
  }
})

describe('the comparison finds each kind of mistake', () => {
  const english = flatten({ a: { one: 'Hi {0}', two: 'Twice {0} {0}', pool: ['{ctx} up', 'next'] }, b: 'Bye' })
  const check = (translated) => compare(english, flatten(translated))

  it('accepts a pool whose lines use the placeholder in another place', () => {
    const same = { a: { one: '{0}, hi', two: '{0} {0}', pool: ['next', 'up {ctx}'] }, b: 'Bye' }
    expect(check(same)).toEqual({ missing: [], unknown: [], wrongType: [], wrongPlaceholders: [] })
  })

  it('finds missing, unknown, mistyped and placeholder errors', () => {
    const broken = { a: { one: 'Hi {1}', two: 'Once {0}', pool: 'next', extra: 'x' } }
    expect(check(broken)).toEqual({
      missing: ['b'],
      unknown: ['a.extra'],
      wrongType: ['a.pool'],
      wrongPlaceholders: ['a.one', 'a.two', 'a.pool'],
    })
  })
})

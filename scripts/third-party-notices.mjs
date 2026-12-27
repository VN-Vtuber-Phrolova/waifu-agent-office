// Writes the license texts of everything compiled into the desktop app.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const OUT = resolve('src-tauri/THIRD-PARTY-NOTICES.txt')
// Code from these npm packages ends up in the built page. The rest are build tools.
const WEB = ['react', 'react-dom', 'scheduler', 'zustand', 'tailwindcss']
const isLicense = (name) => /^(licen[cs]e|copying|notice|unlicense)/i.test(name)

const read = (folder) => readdirSync(folder, { withFileTypes: true })
  .filter((f) => f.isFile() && isLicense(f.name))
  .map((f) => readFileSync(join(folder, f.name), 'utf8').replace(/\r\n/g, '\n').trim())

const { packages, resolve: graph } = JSON.parse(execFileSync('cargo', [
  'metadata', '--locked', '--format-version', '1', '--filter-platform', 'x86_64-pc-windows-msvc',
  '--manifest-path', 'src-tauri/Cargo.toml',
], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
const used = new Set(graph.nodes.map((n) => n.id))

const items = [
  ...packages.filter((p) => used.has(p.id) && p.source).map((p) => ({
    name: p.name, version: p.version, license: p.license ?? 'see text', authors: p.authors.join(', '),
    source: `https://crates.io/crates/${p.name}/${p.version}`, texts: read(dirname(p.manifest_path)),
  })),
  ...WEB.map((name) => {
    const folder = resolve('node_modules', name)
    const p = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
    return { name, version: p.version, license: p.license, authors: '', source: `https://www.npmjs.com/package/${name}/v/${p.version}`, texts: read(folder) }
  }),
].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))

// Some crates publish without the file. Their stated license is standard, so use its text from a sibling.
const standard = (id) => items.find((i) => i.license === id && i.texts.length === 1)?.texts[0]
const byText = new Map()
for (const item of items) {
  let texts = item.texts
  if (!texts.length) {
    const id = ['MIT', 'BSD-3-Clause', 'Apache-2.0', 'MPL-2.0'].find((l) => item.license.includes(l))
    const text = id && standard(id)
    if (!text) throw new Error(`No license text for ${item.name} ${item.version} (${item.license})`)
    // The short licenses open with the sibling's own copyright line, which is not true here.
    const terms = /^(MIT|BSD)/.test(id) ? text.replace(/^\s*copyright.*$/gim, '').trim() : text
    texts = [`${item.name} states "${item.license}" but ships no text.${item.authors ? ` Authors: ${item.authors}.` : ''}\n` +
      `Standard ${id} terms:\n\n${terms}`]
  }
  const text = texts.join('\n\n')
  byText.set(text, [...(byText.get(text) ?? []), item])
}

const rule = '='.repeat(78)
writeFileSync(OUT, 'Waifu Agent Office includes the software below. Source code is at each link.\n\n' +
  [...byText].map(([text, group]) => `${rule}\n${group.map((i) => `${i.name} ${i.version}  (${i.license})  ${i.source}`).join('\n')}\n${rule}\n\n${text}\n`).join('\n'))
console.log(`Notices for ${items.length} packages written.`)

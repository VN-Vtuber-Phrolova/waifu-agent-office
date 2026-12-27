// Builds the Windows installer. See src-tauri/README.md, "Build the installer".
// Set WINDOWS_CERTIFICATE_THUMBPRINT to sign with a certificate from the Windows certificate store.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const run = (command, args) => {
  const { status, error } = spawnSync(command, args, { stdio: 'inherit' })
  if (status !== 0) throw error ?? new Error(`${command} ${args[0]} failed with code ${status}`)
}

if (existsSync('src/config/agentNames.local.json')) {
  throw new Error('src/config/agentNames.local.json would put your personal names into the installer. Move it away first.')
}

const thumbprint = process.env.WINDOWS_CERTIFICATE_THUMBPRINT?.replace(/\s/g, '')
if (thumbprint && !/^[0-9a-f]{40}$/i.test(thumbprint)) throw new Error('WINDOWS_CERTIFICATE_THUMBPRINT must be 40 hex digits.')
const signing = { bundle: { windows: {
  certificateThumbprint: thumbprint,
  digestAlgorithm: 'sha256',
  timestampUrl: process.env.WINDOWS_TIMESTAMP_URL || 'http://timestamp.digicert.com',
} } }

run(process.execPath, ['scripts/build-desktop.mjs'])
run(process.execPath, ['scripts/third-party-notices.mjs'])
run(process.execPath, ['node_modules/@tauri-apps/cli/tauri.js', 'build',
  '--config', 'src-tauri/tauri.bundle.conf.json',
  ...(thumbprint ? ['--config', JSON.stringify(signing)] : []),
  ...process.argv.slice(2), '--', '--locked'])
console.log(thumbprint ? 'Signed with the chosen certificate.' : 'UNSIGNED: Windows will warn people who download this installer.')

import { build } from 'vite'
import { cp } from 'node:fs/promises'

// Only the office UI belongs in the binary. Keep web bridges and hook scripts out.
await build({ mode: 'desktop', publicDir: false, build: { outDir: 'src-tauri/dist' } })
for (const asset of ['assets', 'skins', 'favicon.svg']) {
  await cp('public/' + asset, 'src-tauri/dist/' + asset, { recursive: true })
}

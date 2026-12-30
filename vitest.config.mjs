import { configDefaults, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.mjs'

// The published CLI loads vite.config.mjs without development dependencies.
export default mergeConfig(viteConfig, {
  test: { exclude: [...configDefaults.exclude, 'scripts/live-office.test.mjs'] },
})

import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite-plus'
import { playwright } from 'vite-plus/test/browser-playwright'

// The component tests, in Chromium. Own config, picked up by one line of the root vite.config.ts:
// they need the Svelte compiler, and they live in test/ so the root globs for src/**/*.test.* skip them.
export default defineConfig({
  plugins: [svelte({ configFile: false })],
  // Packages import each other from source, as in the root config.
  resolve: { conditions: ['@liquidglass/source', 'module', 'browser', 'development|production'] },
  test: {
    name: 'svelte',
    // One file at a time: WebGL on a software GPU takes a core per page, and frame-stepped tests starve.
    fileParallelism: false,
    include: ['test/**/*.browser.test.ts'],
    browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: 'chromium' }] },
  },
})

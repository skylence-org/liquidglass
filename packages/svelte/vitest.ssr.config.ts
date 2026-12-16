import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite-plus'

// Server rendering, in Node: the Svelte plugin compiles components for the server here, and svelte
// resolves to its server build (no `browser` condition).
export default defineConfig({
  plugins: [svelte({ configFile: false })],
  resolve: { conditions: ['@liquidglass/source', 'module', 'development|production'] },
  test: { name: 'unit:svelte', environment: 'node', include: ['test/**/*.ssr.test.ts'] },
})

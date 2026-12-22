import { defineConfig } from 'vite-plus'
import { playwright } from 'vite-plus/test/browser-playwright'

// This package's browser tests (Vitest browser mode, Chromium). They live in test/, not src/, so the
// root's unit and browser globs never pick them up; the root vite.config.ts lists this file.
export default defineConfig({
  root: import.meta.dirname,
  resolve: { conditions: ['@liquidglass/source', 'module', 'browser', 'development|production'] },
  // Vue's bundler build wants its feature flags set; these are the defaults, set once so it stays quiet.
  define: { __VUE_OPTIONS_API__: true, __VUE_PROD_DEVTOOLS__: false, __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false },
  // Found in the first test run otherwise, which reloads the page and the run.
  optimizeDeps: {
    include: [
      'vue',
      'vue/server-renderer',
      'react',
      'react-dom',
      'react-dom/client',
      'react-dom/server',
      'vite-plus/test/browser',
    ],
  },
  test: {
    name: 'browser:vue',
    // Polls wait up to 5 s, not Vitest's 1 s: the first glass of a page sets WebGL up, and on a software GL a frame is slow.
    expect: { poll: { timeout: 5000 } },
    include: ['test/**/*.test.ts'],
    browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: 'chromium' }] },
  },
})

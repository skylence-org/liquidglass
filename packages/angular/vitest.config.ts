import { angular } from '@analogjs/vite-plugin-angular'
import { defineConfig } from 'vite-plus'
import { playwright } from 'vite-plus/test/browser-playwright'

// The Angular tests: TestBed in Vitest's browser mode (Chromium), the components compiled by
// Analog's Angular plugin. A project of its own, apart from the root's `browser` project, because
// that one compiles React's JSX and this one needs the Angular compiler.
export default defineConfig({
  plugins: [angular({ tsconfig: new URL('tsconfig.spec.json', import.meta.url).pathname })],
  // Analog compiles the .ts files and turns Vite's own transform off; it stays on for React's .tsx,
  // which the test that compares the two buttons renders.
  oxc: { include: /\.tsx$/u, jsx: { runtime: 'automatic' } },
  // Known up front, so Vite never reloads the page to optimise them halfway through a run.
  optimizeDeps: {
    include: [
      'react',
      'react/jsx-runtime',
      'react-dom',
      'react-dom/client',
      'react-dom/server',
      '@angular/common',
      '@angular/forms',
      '@angular/platform-server',
      '@angular/platform-browser',
    ],
  },
  resolve: {
    conditions: ['@liquidglass/source', 'module', 'browser', 'development|production'],
  },
  test: {
    name: 'browser:angular',
    // Polls wait up to 5 s, not Vitest's 1 s: the first glass of a page sets WebGL up, and on a software GL a frame is slow.
    expect: { poll: { timeout: 5000 } },
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: 'chromium' }] },
  },
})

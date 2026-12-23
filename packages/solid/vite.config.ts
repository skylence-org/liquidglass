import { transformAsync } from '@babel/core'
import { defineConfig, type Plugin } from 'vite-plus'
import type { PackUserConfig } from 'vite-plus/pack'
import { playwright } from 'vite-plus/test/browser-playwright'
import solid from 'vite-plugin-solid'

import { renderCases, renderServer } from './test/server.ts'

/**
 * Solid's JSX is not React's: it compiles to DOM templates (or, for the server, to strings), which
 * Rolldown cannot do. This runs Solid's Babel preset over the package's .tsx files: `dom` for the
 * browser build, `ssr` for the server build. (The presets are found from the package's folder, where
 * `npm run build` runs.)
 */
function compileSolid(generate: 'dom' | 'ssr'): Plugin {
  return {
    name: `solid-${generate}`,
    async transform(code, id) {
      if (!id.endsWith('.tsx')) return null
      const result = await transformAsync(code, {
        filename: id,
        presets: [
          ['babel-preset-solid', { generate, hydratable: true }],
          ['@babel/preset-typescript', { isTSX: true, allExtensions: true }],
        ],
        sourceMaps: true,
        configFile: false,
        babelrc: false,
      })
      return result?.code === null || result?.code === undefined ? null : { code: result.code, map: result.map }
    },
  }
}

/** A library build of this package: ESM with source maps. */
const build = (config: PackUserConfig): PackUserConfig => ({ format: ['esm'], sourcemap: true, ...config })

export default defineConfig({
  // Three builds of one source, as Solid libraries ship: the browser build (dist/index.mjs), the
  // server build (dist/server.mjs), and the source with its JSX kept (dist/source/index.jsx, the
  // `solid` export condition) for an app whose own Solid compiler builds it.
  pack: [
    build({ entry: { index: 'src/index.ts' }, dts: true, plugins: [compileSolid('dom')] }),
    build({ entry: { server: 'src/index.ts' }, dts: false, clean: false, plugins: [compileSolid('ssr')] }),
    build({
      entry: { index: 'src/index.ts' },
      outDir: 'dist/source',
      dts: false,
      clean: false,
      // The tsconfig's `jsx: preserve` keeps the JSX; only the extension needs saying.
      outExtensions: () => ({ js: '.jsx' }),
    }),
  ],
  // Compiled for hydration, as the published build is.
  plugins: [solid({ solid: { hydratable: true } })],
  resolve: {
    conditions: ['@liquidglass/source', 'module', 'browser', 'development|production'],
    // The React package as it is published: its source is JSX that Solid's compiler would take for Solid's.
    alias: { '@skylence-ai/liquidglass-react': new URL('../react/dist/index.mjs', import.meta.url).pathname },
  },
  // React's modules, first met by the parity test, would be found mid-run and reload the page.
  optimizeDeps: { include: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', 'react-dom/server'] },
  test: {
    name: 'browser:solid',
    // Polls wait up to 5 s, not Vitest's 1 s: the first glass of a page sets WebGL up, and on a software GL a frame is slow.
    expect: { poll: { timeout: 5000 } },
    include: ['test/**/*.test.tsx'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
      commands: { renderCases, renderServer },
    },
  },
})

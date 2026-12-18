import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { build } from 'vite'
import { describe, expect, it } from 'vite-plus/test'

const core = resolve(import.meta.dirname, '../packages/core/src')

// A bundler reads core from source (the @liquidglass/source condition) and may skip the barrel entry
// if the package says it has no side effects: the call that puts the page-effects hook on the global
// object (src/index.ts) is then gone, and no page effect plays. This bundles an app that imports only
// createGlass and turnTheme and checks the call is in the output.
/** The code of every chunk of a bundle, `build` having been told not to write. */
const codeOf = (result: Awaited<ReturnType<typeof build>>): string =>
  [result]
    .flat()
    .flatMap((r) => ('output' in r ? r.output : []))
    .map((o) => ('code' in o ? o.code : ''))
    .join('\n')

describe('the page-effects hook in a production bundle', () => {
  it('survives an app that imports createGlass and page-effects from source', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'liquidglass-hook-'))
    try {
      const entry = join(dir, 'main.ts')
      writeFileSync(
        entry,
        "import { createGlass } from '@skylence-ai/liquidglass'\nimport { turnTheme } from '@skylence-ai/liquidglass/page-effects'\nObject.assign(globalThis, { createGlass, turnTheme })\n",
      )
      const result = await build({
        root: dir,
        logLevel: 'silent',
        configFile: false,
        resolve: {
          alias: {
            '@skylence-ai/liquidglass/page-effects': join(core, 'page-effects/index.ts'),
            '@skylence-ai/liquidglass': join(core, 'index.ts'),
          },
        },
        build: { write: false, minify: false, lib: { entry, formats: ['es'] } },
      })
      const code = codeOf(result)
      expect(code).toContain('internal@1')
      expect(code).toMatch(/Reflect\.set\(globalThis, KEY/u)
    } finally {
      rmSync(dir, { recursive: true })
    }
  }, 60_000)
})

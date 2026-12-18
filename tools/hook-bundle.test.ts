import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { build } from 'vite'
import { describe, expect, it } from 'vite-plus/test'

const core = resolve(import.meta.dirname, '../packages/core/src')

/** The code of every chunk of a bundle, `build` having been told not to write. */
const codeOf = (result: Awaited<ReturnType<typeof build>>): string =>
  [result]
    .flat()
    .flatMap((r) => ('output' in r ? r.output : []))
    .map((o) => ('code' in o ? o.code : ''))
    .join('\n')

/** Bundles an app (its source text) from core's source, as a site on the @liquidglass/source condition does. */
async function bundle(app: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'liquidglass-hook-'))
  try {
    const entry = join(dir, 'main.ts')
    writeFileSync(entry, app)
    return codeOf(
      await build({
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
      }),
    )
  } finally {
    rmSync(dir, { recursive: true })
  }
}

// A bundler reads core from source (the @liquidglass/source condition) and skips an entry the package
// says has no side effects: the call that puts the page-effects hook on the global object (src/index.ts)
// is then gone, and no page effect plays. The reader (page-effects/hook.ts) always carries the key, so
// the check is for the writer.
const WRITER = /Reflect\.set\(globalThis,/u

describe('the page-effects hook in a production bundle', () => {
  it('survives an app that imports createGlass and page-effects', async () => {
    const code = await bundle(
      "import { createGlass } from '@skylence-ai/liquidglass'\nimport { turnTheme } from '@skylence-ai/liquidglass/page-effects'\nObject.assign(globalThis, { createGlass, turnTheme })\n",
    )
    expect(code).toMatch(WRITER)
  }, 60_000)

  it('survives an app that imports only page-effects', async () => {
    const code = await bundle(
      "import { turnTheme } from '@skylence-ai/liquidglass/page-effects'\nObject.assign(globalThis, { turnTheme })\n",
    )
    expect(code).toMatch(WRITER)
  }, 60_000)
})

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { build } from 'vite'
import { describe, expect, it } from 'vite-plus/test'

const core = resolve(import.meta.dirname, '../packages/core/src')

/** What the page effects draw their field with: in no chunk that an app loads at once. */
const FIELD = 'data-page-lean'

/** Bundles an app (its source text) from core's source, and says which chunks hold the page effects. */
async function chunks(app: string): Promise<{ entry: string; rest: string[] }> {
  const dir = mkdtempSync(join(tmpdir(), 'liquidglass-toast-'))
  try {
    const entry = join(dir, 'main.ts')
    writeFileSync(entry, app)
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
    const output = [result].flat().flatMap((r) => ('output' in r ? r.output : []))
    const code = output.flatMap((o) => (o.type === 'chunk' ? [{ code: o.code, isEntry: o.isEntry }] : []))
    return { entry: code.find((c) => c.isEntry)?.code ?? '', rest: code.filter((c) => !c.isEntry).map((c) => c.code) }
  } finally {
    rmSync(dir, { recursive: true })
  }
}

// A toaster gathers the page, but the effects are a module of their own that it loads when it is made:
// a bundle of an app that makes toasts has them in a chunk to load later, never in the entry.
describe('the page effects in an app that makes toasts', () => {
  it('are a chunk of their own, not in the entry', async () => {
    const { entry, rest } = await chunks(
      "import { createToaster } from '@skylence-ai/liquidglass'\nObject.assign(globalThis, { toaster: createToaster() })\n",
    )
    expect(entry).not.toContain(FIELD)
    expect(rest.some((code) => code.includes(FIELD))).toBe(true)
  }, 60_000)
  it('are in the entry of an app that imports them itself (the marker is the right one)', async () => {
    const { entry } = await chunks(
      "import { gatherPage } from '@skylence-ai/liquidglass/page-effects'\nObject.assign(globalThis, { gatherPage })\n",
    )
    expect(entry).toContain(FIELD)
  }, 60_000)
})

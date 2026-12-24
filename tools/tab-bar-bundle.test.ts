import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { build } from 'vite'
import { describe, expect, it } from 'vite-plus/test'

const core = resolve(import.meta.dirname, '../packages/core/src')

/** Text only the tab bar has: a uniform of its lens, its moving pill, and its mark in the page. */
const MARKS = ['uBarBox', 'glassPill', 'data-glass-tab-bar']

/** Bundles an app (its source text) from core's source, and says which of the tab bar's marks are in it. */
async function marksIn(app: string): Promise<string[]> {
  const dir = mkdtempSync(join(tmpdir(), 'liquidglass-tab-bar-'))
  try {
    const entry = join(dir, 'main.ts')
    writeFileSync(entry, app)
    const result = await build({
      root: dir,
      logLevel: 'silent',
      configFile: false,
      resolve: { alias: { '@skylence-ai/liquidglass': join(core, 'index.ts') } },
      build: { write: false, minify: false, lib: { entry, formats: ['es'] } },
    })
    const output = [result].flat().flatMap((r) => ('output' in r ? r.output : []))
    const code = output.map((o) => (o.type === 'chunk' ? o.code : '')).join('\n')
    return MARKS.filter((mark) => code.includes(mark))
  } finally {
    rmSync(dir, { recursive: true })
  }
}

describe('the tab bar in an app', () => {
  it('is not there for tabs and buttons', async () => {
    expect(
      await marksIn(
        "import { createGlass, createTabs } from '@skylence-ai/liquidglass'\nObject.assign(globalThis, { createGlass, createTabs })\n",
      ),
    ).toEqual([])
  }, 60_000)
  it('is there for createTabBar (the marks are the right ones)', async () => {
    expect(
      await marksIn(
        "import { createTabBar } from '@skylence-ai/liquidglass'\nObject.assign(globalThis, { createTabBar })\n",
      ),
    ).toEqual(MARKS)
  }, 60_000)
})

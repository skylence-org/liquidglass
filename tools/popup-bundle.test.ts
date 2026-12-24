import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

import { build } from 'vite'
import { expect, it } from 'vite-plus/test'

const core = resolve(import.meta.dirname, '../packages/core/src/index.ts')

/** Bundles an app (its source text) from core's source, and names the files of a popup's opening that are in it. */
async function openingsIn(app: string): Promise<string[]> {
  const dir = mkdtempSync(join(tmpdir(), 'liquidglass-popup-'))
  try {
    const entry = join(dir, 'main.ts')
    writeFileSync(entry, app)
    const result = await build({
      root: dir,
      logLevel: 'silent',
      configFile: false,
      resolve: { alias: { '@skylence-ai/liquidglass': core } },
      build: { write: false, minify: false, lib: { entry, formats: ['es'] } },
    })
    const output = [result].flat().flatMap((r) => ('output' in r ? r.output : []))
    return output
      .flatMap((o) => (o.type === 'chunk' ? Object.entries(o.modules) : []))
      .flatMap(([file, { renderedLength }]) => (renderedLength > 0 ? [basename(file)] : []))
      .filter((file) => file.startsWith('popup'))
  } finally {
    rmSync(dir, { recursive: true })
  }
}

const app = (name: string): string =>
  `import { ${name} } from '@skylence-ai/liquidglass'\nObject.assign(globalThis, { ${name} })\n`

it('an app with a glass button has nothing in it of how a popup opens', async () => {
  expect(await openingsIn(app('createGlass'))).toEqual([])
}, 60_000)

it('an app with a menu has the growing menu (the names are the right ones)', async () => {
  expect(await openingsIn(app('createMenu'))).toEqual(expect.arrayContaining(['popup-grow.ts', 'popup-growth.ts']))
}, 60_000)

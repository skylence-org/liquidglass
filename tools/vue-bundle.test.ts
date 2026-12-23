import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { build } from 'vite'
import { expect, it } from 'vite-plus/test'

const packages = resolve(import.meta.dirname, '../packages')

/** Builds the Vue package as its own script does, bundles an app from that, and names the components that are in it. */
async function componentsIn(app: string): Promise<string[]> {
  const dir = mkdtempSync(join(tmpdir(), 'liquidglass-vue-'))
  try {
    // (Its `sideEffects` is what lets a bundler leave a module out.)
    copyFileSync(join(packages, 'vue/package.json'), join(dir, 'package.json'))
    execFileSync('npm', ['run', 'build', '--', '--out-dir', join(dir, 'dist')], { cwd: join(packages, 'vue') })
    const entry = join(dir, 'main.ts')
    writeFileSync(entry, app)
    const result = await build({
      root: dir,
      logLevel: 'silent',
      configFile: false,
      resolve: {
        alias: {
          '@skylence-ai/liquidglass/page-effects': join(packages, 'core/src/page-effects/index.ts'),
          '@skylence-ai/liquidglass': join(packages, 'core/src/index.ts'),
        },
      },
      build: { write: false, minify: false, lib: { entry, formats: ['es'] }, rolldownOptions: { external: ['vue'] } },
    })
    const output = [result].flat().flatMap((r) => ('output' in r ? r.output : []))
    const code = output.map((o) => (o.type === 'chunk' ? o.code : '')).join('\n')
    return [...code.matchAll(/\bname: "(?<name>Glass\w*)"/gu)].map((found) => found[1] ?? '')
  } finally {
    rmSync(dir, { recursive: true })
  }
}

// `defineComponent(...)` is a call, and a bundler keeps a call it cannot see through, with all of the glass package it
// names. So each module of the package is a file of its own, and those an app imports nothing from are left out.
it('an app with a Vue button has no other component in it', async () => {
  const components = await componentsIn(
    "import { GlassButton } from './dist/index.mjs'\nObject.assign(globalThis, { GlassButton })\n",
  )
  expect(components).toEqual(['GlassButton'])
}, 60_000)

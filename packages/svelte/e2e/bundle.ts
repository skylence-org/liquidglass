import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { svelte } from '@sveltejs/vite-plugin-svelte'
import { build } from 'vite-plus'

const dist = fileURLToPath(new URL('../dist/index.js', import.meta.url))
const root = fileURLToPath(new URL('..', import.meta.url))

/**
 * The page's script: the four-colour scene, and a GlassButton from the built package (dist) mounted
 * over it with that canvas as its backdrop.
 */
const entry = `
import { createRawSnippet, mount } from 'svelte'
import { GlassButton } from ${JSON.stringify(dist)}

const scene = document.getElementById('scene')
const ctx = scene.getContext('2d')
for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
  ctx.fillStyle = c
  ctx.fillRect(x, y, 200, 200)
}
mount(GlassButton, {
  target: document.body,
  props: {
    id: 'b',
    size: 'xl',
    backdrop: scene,
    style: 'position:absolute;left:80px;top:160px',
    children: createRawSnippet(() => ({ render: () => '<span>Play</span>' })),
  },
})
document.body.dataset.ready = ''
`

let bundled: Promise<string> | undefined

/**
 * The page's script as one module. Svelte components are source files, so the built package (dist)
 * still goes through the Svelte compiler, as it does in a user's app; the core package resolves to
 * its built bundle (no source condition).
 */
export function bundle(): Promise<string> {
  bundled ??= (async () => {
    const result = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [
        svelte({ configFile: false }),
        {
          name: 'page-entry',
          resolveId: (id) => (id === 'virtual:page-entry' ? '\0page-entry' : undefined),
          load: (id) => (id === '\0page-entry' ? entry : undefined),
        },
      ],
      build: { write: false, minify: false, rolldownOptions: { input: 'virtual:page-entry' } },
    })
    const outputs = (Array.isArray(result) ? result : [result]).flatMap((one) => ('output' in one ? one.output : []))
    const chunk = outputs.find((output) => output.type === 'chunk')
    if (chunk === undefined) throw new Error(`no bundle in ${join(root, 'dist')}`)
    return chunk.code
  })()
  return bundled
}

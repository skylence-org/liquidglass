import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { expect, it } from 'vite-plus/test'

const src = fileURLToPath(new URL('../packages/svelte/src/', import.meta.url))

// svelte-package writes such an import into the component's declaration beside the component of that name, and the
// default export is then the type: `import { GlassBadge }` is an error under verbatimModuleSyntax, SvelteKit's default.
it('no Svelte component imports a type that has its own name', () => {
  const components = readdirSync(src).filter((file) => file.endsWith('.svelte'))
  expect(components.length).toBeGreaterThan(50)
  const clash = components.filter((file) =>
    new RegExp(String.raw`^\s*import [^']*\b(?<!as )${file.replace('.svelte', '')}\b(?! as )[^']*'`, 'mu').test(
      readFileSync(src + file, 'utf8'),
    ),
  )
  expect(clash).toEqual([])
})

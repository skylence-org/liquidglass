import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vite-plus/test'

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

// Every package holds ported code, and npm packs only what is in the package's own folder. The root NOTICE is the
// one to edit; `for p in packages/*/; do cp NOTICE "$p"; done` brings the others up to date.
describe.each(['core', 'react', 'vue', 'svelte', 'solid', 'angular'])('the %s package', (name) => {
  it('has the NOTICE of the repository', () => {
    expect(read(`packages/${name}/NOTICE`)).toBe(read('NOTICE'))
  })

  it('publishes it', () => {
    expect(JSON.parse(read(`packages/${name}/package.json`))).toHaveProperty(
      'files',
      expect.arrayContaining(['NOTICE']),
    )
  })
})

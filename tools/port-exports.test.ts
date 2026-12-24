import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vite-plus/test'

const index = (port: string): string =>
  readFileSync(new URL(`../packages/${port}/src/index.ts`, import.meta.url), 'utf8')
const propsTypes = (port: string): string[] => [...new Set(index(port).match(/\bGlass\w*Props\b/gu))]

/** In React first: the other packages get it in the next change, and this goes. */
const COMING = new Set(['GlassTabBarPanelProps', 'GlassTabBarProps'])

// (Angular's components have inputs, and no type of them all.)
describe.each(['vue', 'svelte', 'solid'])('the %s package', (port) => {
  it("exports the type of a component's props wherever React's does", () => {
    expect(propsTypes(port)).toEqual(expect.arrayContaining(propsTypes('react').filter((name) => !COMING.has(name))))
  })
})

it.each(['react', 'vue', 'svelte', 'solid', 'angular'])('the %s package exports the type of its toast()', (port) => {
  expect(index(port)).toMatch(/\bToastFunction\b/u)
})

// (Angular's is GlassBackdrop.)
it.each(['react', 'vue', 'svelte', 'solid'])('the %s package exports the type of a backdrop', (port) => {
  expect(index(port)).toMatch(/\bSourceBackdrop\b/u)
})

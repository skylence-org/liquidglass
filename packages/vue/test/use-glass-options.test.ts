import { createGlass } from '@skylence-ai/liquidglass'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { useGlass, type UseGlassOptions } from '../src/index.ts'
import { cleanup, mount } from './support.ts'

vi.mock('@skylence-ai/liquidglass', { spy: true })

// Every option of createGlass, which the type checker asks for here: a new one that is not passed on fails the test.
const ALL: Required<UseGlassOptions> = {
  refraction: 20,
  bevel: 40,
  tint: 0.5,
  shadow: { offset: 0.5, softness: 2 },
  kind: 'button',
  blur: 3,
  restHeight: 48,
  optics: { saturation: 1 },
  material: 'clear',
  backdrop: document.createElement('canvas'),
  live: true,
  interactive: true,
  pull: true,
  droplet: true,
  tier: 'css',
}

afterEach(cleanup)

it('useGlass gives createGlass every option, and makes the glass again only when one says something else', async () => {
  const options = shallowRef<UseGlassOptions>(ALL)
  const Probe = defineComponent({
    setup() {
      const element = shallowRef<HTMLElement | null>(null)
      useGlass(element, options)
      return () => h('div', { ref: element })
    },
  })
  await mount(() => h(Probe))
  expect(vi.mocked(createGlass).mock.lastCall?.[1]).toEqual(ALL)
  options.value = { ...ALL, shadow: { offset: 1 } }
  await nextTick()
  expect(vi.mocked(createGlass).mock.lastCall?.[1]).toEqual({ ...ALL, shadow: { offset: 1 } })
})

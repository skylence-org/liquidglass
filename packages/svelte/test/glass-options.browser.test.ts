import { createGlass } from '@skylence-ai/liquidglass'
import { expect, it, vi } from 'vite-plus/test'

import { glass, type GlassAttachmentOptions } from '../src/index.ts'

vi.mock('@skylence-ai/liquidglass', { spy: true })

// Every option of createGlass, which the type checker asks for here: a new one that is not passed on fails the test.
const ALL: Required<GlassAttachmentOptions> = {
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

it('the glass attachment gives createGlass every option', async () => {
  const off = glass(ALL)(document.createElement('div'))
  await expect.poll(() => vi.mocked(createGlass).mock.lastCall?.[1]).toEqual(ALL)
  off?.()
})

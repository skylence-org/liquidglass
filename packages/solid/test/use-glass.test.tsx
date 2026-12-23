import { createGlass } from '@skylence-ai/liquidglass'
import { createSignal, type JSX } from 'solid-js'
import { render } from 'solid-js/web'
import { expect, it, vi } from 'vite-plus/test'

import { useGlass, type UseGlassOptions } from '../src/index.ts'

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

const last = (): unknown => vi.mocked(createGlass).mock.lastCall?.[1]

it('useGlass gives createGlass every option, and makes the glass again only when one says something else', async () => {
  const [options, setOptions] = createSignal<UseGlassOptions>(ALL)
  const Probe = (): JSX.Element => {
    let element: HTMLDivElement | undefined
    useGlass(() => element, options)
    return (
      <div
        ref={(node) => {
          element = node
        }}
      />
    )
  }
  const unmount = render(() => <Probe />, document.createElement('div'))
  await expect.poll(last).toEqual(ALL)
  setOptions({ ...ALL, shadow: { softness: 2, offset: 0.5 } })
  expect(createGlass).toHaveBeenCalledTimes(1)
  setOptions({ ...ALL, shadow: { offset: 1 } })
  await expect.poll(last).toEqual({ ...ALL, shadow: { offset: 1 } })
  unmount()
})

import { createGlass } from '@skylence-ai/liquidglass'
import { useRef, type ReactElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vite-plus/test'

import { useGlass, type UseGlassOptions } from './index.ts'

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

function Probe({ options }: { options: UseGlassOptions }): ReactElement {
  const ref = useRef<HTMLDivElement>(null)
  useGlass(ref, options)
  return <div ref={ref} />
}

it('useGlass gives createGlass every option, and makes the glass again only when one says something else', () => {
  const root = createRoot(document.createElement('div'))
  const render = (options: UseGlassOptions): void => {
    flushSync(() => {
      root.render(<Probe options={options} />)
    })
  }
  render(ALL)
  expect(vi.mocked(createGlass).mock.lastCall?.[1]).toEqual(ALL)
  render({ ...ALL, shadow: { softness: 2, offset: 0.5 } })
  expect(createGlass).toHaveBeenCalledTimes(1)
  render({ ...ALL, shadow: { offset: 1 } })
  expect(vi.mocked(createGlass).mock.lastCall?.[1]).toEqual({ ...ALL, shadow: { offset: 1 } })
  root.unmount()
})

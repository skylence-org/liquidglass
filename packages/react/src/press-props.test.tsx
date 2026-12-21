import * as core from '@skylence-ai/liquidglass'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { GlassCheckbox } from './checkbox.tsx'
import { GlassSlider } from './slider.tsx'
import { GlassSwitch } from './switch.tsx'

// pressSpeed and pressBounce (their #87) reach the glass from React, and a new one makes the glass again. What the
// spring does with them is press-spring.test.ts's and the e2e specs'.
vi.mock('@skylence-ai/liquidglass', { spy: true })

type Press = { pressSpeed?: number; pressBounce?: number }
const controls = [
  { name: 'GlassSlider', create: core.createSlider, of: (p: Press): ReactNode => <GlassSlider tier="css" {...p} /> },
  { name: 'GlassSwitch', create: core.createSwitch, of: (p: Press): ReactNode => <GlassSwitch tier="css" {...p} /> },
  {
    name: 'GlassCheckbox',
    create: core.createCheckbox,
    of: (p: Press): ReactNode => <GlassCheckbox tier="css" {...p} />,
  },
]

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  root?.unmount()
  root = null
  host?.remove()
  host = null
  vi.clearAllMocks()
})

describe.each(controls)('the press of $name', ({ create, of }) => {
  it('is what its props say, and is left to the glass without them', () => {
    host = document.createElement('div')
    document.body.append(host)
    const mounted = createRoot(host)
    root = mounted
    const show = (press: Press): unknown => {
      flushSync(() => {
        mounted.render(of(press))
      })
      return vi.mocked(create).mock.lastCall?.[1]
    }
    const plain = show({})
    expect(plain).toMatchObject({ tier: 'css' })
    expect(plain).not.toHaveProperty('pressSpeed')
    expect(plain).not.toHaveProperty('pressBounce')
    expect(show({ pressSpeed: 40, pressBounce: 0.9 })).toMatchObject({ pressSpeed: 40, pressBounce: 0.9 })
    expect(show({ pressSpeed: 40, pressBounce: 0 })).toMatchObject({ pressSpeed: 40, pressBounce: 0 })
  })
})

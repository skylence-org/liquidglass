import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { CASES } from './cases.ts'
import { cleanup, frames, render, styled } from './helpers.ts'
import type { Case } from './same.ts'
import { shapes, type Shape } from './shape.ts'

beforeAll(async () => {
  await styled()
})
afterEach(async () => {
  await cleanup()
  vi.restoreAllMocks()
})

/** What React's component is on the page. It goes before Svelte's comes, in the same place: a popup says where it lies, and opening a second one closes the first. */
async function reactShapes(react: Case['react']): Promise<Shape[]> {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    flushSync(() => {
      root.render(react())
    })
    await frames(3)
    return shapes(host)
  } finally {
    root.unmount()
    host.remove()
  }
}

const slides = CASES.filter(({ name }) => name.startsWith('GlassSlideToConfirm'))

describe('the same DOM as the React binding once mounted', () => {
  it.each(CASES.filter((one) => !slides.includes(one)))('$name', async ({ react, svelte }) => {
    const expected = await reactShapes(react)
    const { component, props } = svelte()
    const page = render(component, props)
    await frames(3)
    expect(shapes(page)).toEqual(expected)
  })

  // Without WebGL2: its glass comes on when its painter has loaded, sooner for the second of the two, and is no part of
  // the markup either makes.
  it.each(slides)('$name', async ({ react, svelte }) => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(OffscreenCanvas.prototype, 'getContext').mockReturnValue(null)
    const expected = await reactShapes(react)
    const { component, props } = svelte()
    const page = render(component, props)
    await frames(3)
    expect(shapes(page)).toEqual(expected)
  })
})

import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { CASES } from './cases.ts'
import { cleanup, frames, render, styled } from './helpers.ts'
import { shapes } from './shape.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

describe('the same DOM as the React binding once mounted', () => {
  it.each(CASES)('$name', async ({ react, svelte }) => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      flushSync(() => {
        root.render(react())
      })
      const { component, props } = svelte()
      const page = render(component, props)
      await frames(2)
      expect(shapes(page)).toEqual(shapes(host))
    } finally {
      root.unmount()
      host.remove()
    }
  })
})

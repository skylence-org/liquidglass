import { afterEach, describe, expect, it } from 'vite-plus/test'

import Acted from './fixtures/Acted.svelte'
import Attached from './fixtures/Attached.svelte'
import { cleanup, filters, render, scale, scene, wait } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

afterEach(cleanup)

const element = (id: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`#${id}`)
  if (found === null) throw new Error(`no #${id}`)
  return found
}

describe('the glass attachment', () => {
  it('makes a link of your own a glass button, with the same look and the same swell', async () => {
    render(Attached, { backdrop: scene() })
    await expect.poll(() => element('b').dataset['glassTier'], { timeout: 5000 }).toBe('webgl2')
    const link = element('b')
    expect(link.tagName).toBe('A')
    link.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(link.style.scale)).toBeGreaterThan(1)
  })

  it('remakes the glass when an option changes, and takes it off on unmount', async () => {
    const props = reactive({ refraction: 4 })
    render(Attached, props)
    await wait()
    expect(scale()).toBe('8')
    props.refraction = 10
    await wait()
    expect(scale()).toBe('20')
    expect(filters()).toBe(1)
    await cleanup()
    expect(filters()).toBe(0)
  })
})

describe('the glassAction action', () => {
  it('puts glass on the element, remakes it when the options change, and takes it off on unmount', async () => {
    const props = reactive({ refraction: 4 })
    render(Acted, props)
    await wait()
    expect(element('a').dataset['glassTier']).toBe('svg')
    expect(scale()).toBe('8')
    props.refraction = 10
    await wait()
    expect(scale()).toBe('20')
    expect(filters()).toBe(1)
    await cleanup()
    expect(filters()).toBe(0)
  })
})

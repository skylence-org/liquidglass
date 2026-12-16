import { tick } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import Acted from './fixtures/Acted.svelte'
import Attached from './fixtures/Attached.svelte'
import { glass, glassAction } from '../src/index.ts'
import { cleanup, filters, frames, render, scale, scene } from './helpers.ts'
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
    await expect.poll(scale).toBe('8')
    props.refraction = 10
    await expect.poll(scale).toBe('20')
    expect(filters()).toBe(1)
    await cleanup()
    expect(filters()).toBe(0)
  })
})

describe('the glassAction action', () => {
  it('puts glass on the element, remakes it when the options change, and takes it off on unmount', async () => {
    const props = reactive({ refraction: 4 })
    render(Acted, props)
    await expect.poll(() => element('a').dataset['glassTier']).toBe('svg')
    expect(scale()).toBe('8')
    props.refraction = 10
    await expect.poll(scale).toBe('20')
    expect(filters()).toBe(1)
    await cleanup()
    expect(filters()).toBe(0)
  })

  it('makes the glass after the flush, as the attachment does, and not at all when it is destroyed first', async () => {
    const node = document.createElement('div')
    document.body.append(node)
    const action = glassAction(node, {}) as { destroy(): void }
    expect(node.dataset['glassTier']).toBeUndefined()
    await expect.poll(() => node.dataset['glassTier']).toBe('svg')
    action.destroy()
    expect(node.dataset['glassTier']).toBeUndefined()
    expect(filters()).toBe(0)

    const early = glassAction(node, {}) as { destroy(): void }
    early.destroy()
    await tick()
    await frames(5)
    expect(node.dataset['glassTier']).toBeUndefined()
    expect(filters()).toBe(0)
    node.remove()
  })

  it('makes one glass, the last options', async () => {
    const node = document.createElement('div')
    document.body.append(node)
    const action = glassAction(node, { refraction: 4 }) as {
      update(next: { refraction: number }): void
      destroy(): void
    }
    action.update({ refraction: 6 })
    action.update({ refraction: 10 })
    await expect.poll(scale).toBe('20')
    await frames(5)
    expect(filters()).toBe(1)
    action.destroy()
    node.remove()
  })
})

describe('a glass that cannot be made', () => {
  // A getter that throws stands in for createGlass failing: the options are read when the glass is made.
  const broken = {
    get refraction(): number {
      throw new Error('no glass')
    },
  }

  it('is reported as an uncaught error by the attachment and by the action, not left as a rejected promise', async () => {
    const reported: unknown[] = []
    const spy = vi.spyOn(globalThis, 'reportError').mockImplementation((error) => {
      reported.push(error)
    })
    try {
      const node = document.createElement('div')
      document.body.append(node)
      const off = glass(broken)(node) as () => void
      const action = glassAction(node, broken) as { destroy(): void }
      await expect.poll(() => reported.length).toBe(2)
      expect(reported.map(String)).toEqual(['Error: no glass', 'Error: no glass'])
      off()
      action.destroy()
      node.remove()
    } finally {
      spy.mockRestore()
    }
  })
})

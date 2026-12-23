import { afterEach, describe, expect, it } from 'vite-plus/test'

import Hero from './fixtures/Hero.svelte'
import Wrap from './fixtures/Wrap.svelte'
import { cleanup, filters, frames, render, scale, scene } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

afterEach(cleanup)

const element = (id: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`#${id}`)
  if (found === null) throw new Error(`no #${id}`)
  return found
}

describe('Glass', () => {
  it('adds the refraction tier after mounting, and takes it off on unmount', async () => {
    render(Wrap, { id: 'g' })
    await expect.poll(() => element('g').dataset['glassTier']).toBe('svg')
    const glass = element('g')
    expect(filters()).toBe(1)
    await cleanup()
    expect(glass.dataset['glassTier']).toBeUndefined()
    expect(filters()).toBe(0)
  })

  it('keeps the tier and its filter when its class and style change', async () => {
    const props = reactive({ id: 'g', class: 'a', style: 'width: 200px' })
    render(Wrap, props)
    await expect.poll(() => element('g').dataset['glassTier']).toBe('svg')
    props.class = 'b'
    props.style = 'width: 260px; height: 80px'
    await expect.poll(() => element('g').className).toBe('b')
    const glass = element('g')
    expect(glass.dataset['glassTier']).toBe('svg')
    expect(glass.style.getPropertyValue('--glass-refraction')).toMatch(/^url\(#liquidglass-\d+\)$/u)
    expect(filters()).toBe(1)
  })

  it('remakes the filter when the refraction changes', async () => {
    const props = reactive({ id: 'g', refraction: 4 })
    render(Wrap, props)
    await expect.poll(scale).toBe('8')
    props.refraction = 10
    await expect.poll(scale).toBe('20')
    expect(filters()).toBe(1)
  })

  it('passes the element to bind:ref', async () => {
    const props = reactive<{ id: string; ref: HTMLDivElement | null }>({ id: 'g', ref: null })
    render(Wrap, props)
    await expect.poll(() => props.ref).toBe(element('g'))
  })

  it('draws itself from a backdrop element, and keeps its canvas when its text changes', async () => {
    const props = reactive({
      id: 'b',
      backdrop: scene('#ff0000'),
      style: 'position: absolute; left: 20px; top: 20px; width: 120px; height: 40px',
      text: 'Save',
    })
    render(Wrap, props)
    const glass = element('b')
    await expect.poll(() => glass.dataset['glassTier']).toBe('webgl2')
    expect(glass.querySelectorAll('canvas[data-glass-canvas]')).toHaveLength(1)
    props.text = 'Saved'
    await expect.poll(() => glass.textContent).toContain('Saved')
    expect(glass.querySelectorAll('canvas[data-glass-canvas]')).toHaveLength(1)
    expect(glass.dataset['glassTier']).toBe('webgl2')
  })

  it('passes interactive on to the glass, which then swells under the mouse', async () => {
    render(Wrap, {
      id: 'i',
      backdrop: scene(),
      interactive: true,
      style: 'position: absolute; left: 20px; top: 20px; width: 120px; height: 40px',
    })
    const glass = element('i')
    await expect.poll(() => glass.dataset['glassTier']).toBe('webgl2')
    expect(glass.hasAttribute('interactive')).toBe(false)
    expect(glass.style.scale).toBe('')
    glass.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(glass.style.scale)).toBeGreaterThan(1)
  })

  it('takes a selector as its backdrop: what the page holds behind it, in the closest ancestor that matches', async () => {
    render(Wrap, {
      id: 's',
      backdrop: 'body',
      style: 'position: absolute; left: 20px; top: 20px; width: 120px; height: 40px',
    })
    await expect.poll(() => element('s').dataset['glassTier']).toBe('webgl2')
  })

  it('reads a backdrop from a sibling bind:this once it is set', async () => {
    render(Hero, {})
    await expect.poll(() => element('r').dataset['glassTier']).toBe('webgl2')
  })

  it('makes the glass once, on webgl2, when a sibling bind:this backdrop lands in the same flush', async () => {
    // The value the tier attribute had before each write: null is "not there", so a null after the first write is a glass made again.
    const before: (string | null)[] = []
    const observer = new MutationObserver((records) => {
      for (const record of records) before.push(record.oldValue)
    })
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-glass-tier'],
      attributeOldValue: true,
    })
    render(Hero, {})
    await expect.poll(() => element('r').dataset['glassTier']).toBe('webgl2')
    // A few more frames, for a glass made again after the first draw to show up as a second null.
    await frames(10)
    for (const record of observer.takeRecords()) before.push(record.oldValue)
    observer.disconnect()
    // Core starts at svg and moves to webgl2 once the backdrop has drawn; the glass must not be torn down and made again on the way.
    expect(before.filter((value) => value === null)).toHaveLength(1)
  })
})

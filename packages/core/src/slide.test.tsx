import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import type { GlassSlideToConfirmOptions } from './slide-options.ts'
import { createSlideToConfirm, type GlassSlideToConfirm } from './slide.ts'

/** Puts glass.css in the page, as a page that imports it has it: its sizes are what the glass draws. */
beforeAll(async () => {
  // (The list of what a page has asked for stops at 250 entries.)
  performance.setResourceTimingBufferSize(10_000)
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

const made: { element: HTMLElement; slide: GlassSlideToConfirm }[] = []
afterEach(() => {
  for (const { element, slide } of made.splice(0)) {
    slide.destroy()
    element.remove()
  }
  vi.restoreAllMocks()
})

function slideOf(options: Partial<GlassSlideToConfirmOptions>): { element: HTMLElement; slide: GlassSlideToConfirm } {
  const element = document.createElement('div')
  element.style.width = '300px'
  element.textContent = 'Slide to pay'
  document.body.append(element)
  const one = { element, slide: createSlideToConfirm(element, { onConfirm: () => 0, hint: false, ...options }) }
  made.push(one)
  return one
}

/** Waits this many frames of the page: for what must not happen. */
async function frames(count: number): Promise<void> {
  for (let left = count; left > 0; left--)
    // oxlint-disable-next-line no-await-in-loop
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        resolve()
      })
    })
}

/** The painter's chunk, once the page has loaded it. */
const painters = (): string[] =>
  performance
    .getEntriesByType('resource')
    .map(({ name }) => name)
    .filter((name) => name.includes('dom-snapshot'))

describe('createSlideToConfirm and its tier', () => {
  // (First in this file, which has a page of its own: the painter is loaded once per page.)
  it("loads no painter with tier 'css', and loads it for a slide that may draw glass", async () => {
    slideOf({ tier: 'css' })
    await frames(10)
    expect(painters()).toEqual([])
    slideOf({})
    await expect.poll(painters, { timeout: 15_000 }).toHaveLength(1)
  })

  it("keeps the css thumb with tier 'css': no canvas and no context, also once another slide draws glass", async () => {
    const contexts = [
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext'),
      vi.spyOn(OffscreenCanvas.prototype, 'getContext'),
    ]
    const plain = slideOf({ tier: 'css' })
    expect(plain.element.querySelector('canvas')).toBeNull()
    expect(contexts.map((spy) => spy.mock.calls)).toEqual([[], []])
    // The same page can draw glass: without the option nothing is held back.
    const glass = slideOf({})
    await expect.poll(() => glass.element.dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
    expect([plain.slide.tier, plain.element.dataset['glassTier']]).toEqual(['css', 'css'])
    expect(plain.element.querySelector('canvas')).toBeNull()
  })

  it('reads the tier as it is made: `set` does not change it, and the css thumb still takes the rest', () => {
    const { element, slide } = slideOf({ tier: 'css' })
    slide.set({ tier: 'webgl2', text: 'Slide to send', disabled: true })
    expect(slide.tier).toBe('css')
    expect(element.querySelector('canvas')).toBeNull()
    expect(element.querySelector('input')?.getAttribute('aria-label')).toBe('Slide to send')
    expect(element.querySelector('input')?.disabled).toBe(true)
  })
})

describe('how far along a slide is', () => {
  it('is on its element in per cent, for what follows it (pullPage), and goes with the slide', async () => {
    const { element, slide } = slideOf({ tier: 'css', onConfirm: () => 0 })
    expect(element.dataset['glassValue']).toBe('0')
    const seen = new Set<string | undefined>()
    const watch = new MutationObserver(() => {
      seen.add(element.dataset['glassValue'])
    })
    watch.observe(element, { attributeFilter: ['data-glass-value'] })
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await expect.poll(() => element.dataset['glassValue'], { timeout: 10_000 }).toBe('100')
    watch.disconnect()
    // (The frames on the way, not only the end of it.)
    expect(seen.size).toBeGreaterThan(2)
    slide.destroy()
    expect(element.dataset['glassValue']).toBeUndefined()
  })
})

/** The animations under an element that never end by themselves. */
const endless = (element: HTMLElement): number =>
  element.getAnimations({ subtree: true }).filter((one) => one.effect?.getComputedTiming().iterations === Infinity)
    .length

describe("a slide to confirm's spinner", () => {
  it('turns while `onConfirm` runs and at no other time: unseen, it would animate without end', async () => {
    const settle: (() => void)[] = []
    const { element } = slideOf({
      tier: 'css',
      shimmer: false,
      onConfirm: () =>
        new Promise<void>((resolve) => {
          settle.push(resolve)
        }),
    })
    const spin = element.querySelector<SVGElement>('[data-glass-slide="spinner"] > svg')
    // (The attribute is what glass.css turns: `[data-glass-spin]`.)
    const turning = (): unknown[] => [spin?.dataset['glassSpin'], endless(element)]
    await frames(3)
    expect(turning()).toEqual([undefined, 0])
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    await expect.poll(turning).toEqual(['', 1])
    settle[0]?.()
    await expect.poll(turning).toEqual([undefined, 0])
  })
})

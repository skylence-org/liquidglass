import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import WrapCard from './fixtures/WrapCard.svelte'
import { byHand, cleanup, frames, given, render, scene } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

// The material and the card's look, as a page that imports glass.css has them.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

afterEach(cleanup)

const card = (): HTMLDivElement => {
  const found = document.querySelector<HTMLDivElement>('#c')
  if (found === null) throw new Error('no card')
  return found
}

/** Waits until the card is drawn on the webgl2 tier (the first glass of a page sets WebGL up, which takes a while). */
async function drawn(): Promise<void> {
  await expect.poll(() => card().dataset['glassTier']).toBe('webgl2')
}

const style = 'position: absolute; left: 100px; top: 100px; width: 200px; height: 200px'
// The press test draws about thirty frames, so it takes a small card: a draw costs by its pixels.
const small = 'position: absolute; left: 100px; top: 100px; width: 100px; height: 100px'

describe('GlassCard', () => {
  it("has the card's look of glass.css until it draws: 28 px corners, a clear border, its tint and shadow", () => {
    render(WrapCard, { id: 'c', style, tier: 'css' as const, text: 'Hi' })
    const s = getComputedStyle(card())
    expect(s.borderTopLeftRadius).toBe('28px')
    expect(s.borderTopWidth).toBe('1px')
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.85)')
    expect(getComputedStyle(card(), '::before').boxShadow).toContain('rgba(0, 0, 0, 0.08)')
  })

  it("draws card glass from the backdrop: the card's own frost, tint and saturation", async () => {
    render(WrapCard, { id: 'c', backdrop: scene('#ff0000'), style, text: 'Hi' })
    await drawn()
    expect(card().dataset['glassTone']).toBe('light')
    // uBlobLook carries the tint's colour and the card's saturation of 1.5.
    await expect.poll(() => given['uBlobLook']).toEqual([1, 1, 1, 1.5])
    expect(given['uFrost']?.[0]).toBeCloseTo(0.85, 5)
  })

  it("passes tint, blur and optics to the glass, and the style is still the caller's", async () => {
    const optics = { saturation: 1, borderAlpha: 0.5, borderColor: '#ff0000' }
    render(WrapCard, { id: 'c', backdrop: scene('#ff0000'), tint: 0.3, blur: 0, optics, style, text: 'Hi' })
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(given['uBlobLook']).toEqual([1, 1, 1, 1])
    expect(given['uBorderAlpha']).toEqual([0.5])
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('30%')
    expect(card().style.getPropertyValue('--glass-card-blur')).toBe('0px')
    expect(card().style.width).toBe('200px')
  })

  it('keeps its glass when the same optics are written with their keys in another order, and makes it again when they change', async () => {
    const props = reactive<{ optics: object }>({
      optics: { saturation: 1, borderAlpha: 0.5, dark: { tint: 0.4, tintColor: '#202020' } },
    })
    render(WrapCard, {
      id: 'c',
      backdrop: scene('#ff0000'),
      style,
      text: 'Hi',
      get optics() {
        return props.optics
      },
    })
    await drawn()
    const canvas = card().querySelector('canvas')
    expect(canvas).not.toBeNull()
    props.optics = { dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.5, saturation: 1 }
    await frames(10)
    // The same glass: its canvas was not taken off and made again.
    expect(card().querySelector('canvas')).toBe(canvas)
    props.optics = { dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.25, saturation: 1 }
    await expect.poll(() => card().querySelector('canvas')).not.toBe(canvas)
    await expect.poll(() => given['uBorderAlpha']).toEqual([0.25])
  })

  it('makes the glass again when the tint changes, and its CSS look follows', async () => {
    const props = reactive({ tint: 0.3 })
    render(WrapCard, {
      id: 'c',
      backdrop: scene('#ff0000'),
      style,
      text: 'Hi',
      get tint() {
        return props.tint
      },
    })
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('30%')
    props.tint = 0.6
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.6, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('60%')
    expect(card().style.width).toBe('200px')
  })

  it('never takes the svg tier: css with no backdrop, and css then webgl2 with one', async () => {
    const tiers: (string | undefined)[] = []
    const watch = new MutationObserver((records) => {
      for (const record of records) tiers.push((record.target as HTMLElement).dataset['glassTier'])
    })
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-glass-tier'] })
    const props = reactive<{ backdrop: HTMLCanvasElement | undefined }>({ backdrop: undefined })
    render(WrapCard, {
      id: 'c',
      style,
      text: 'Hi',
      get backdrop() {
        return props.backdrop
      },
    })
    await expect.poll(() => card().dataset['glassTier']).toBe('css')
    // Their card's fallback is tint, blur and saturate: no rim filter.
    expect(getComputedStyle(card()).backdropFilter).not.toContain('url(')
    props.backdrop = scene('#ff0000')
    await drawn()
    watch.disconnect()
    expect(tiers).not.toContain('svg')
    expect(tiers.at(-1)).toBe('webgl2')
  })

  it('tinted, draws in its own background colour with no backdrop', async () => {
    render(WrapCard, { id: 'c', material: 'tinted' as const, style: `${style}; background-color: #3b82f6`, text: 'Hi' })
    await drawn()
    expect(card().dataset['glassMaterial']).toBe('tinted')
    expect(getComputedStyle(card()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect.poll(() => given['uBlobLook']?.map((v) => Math.round(v * 255))).toEqual([59, 130, 246, 383])
  })

  it('takes the light under a press, and does not swell', async () => {
    const by = byHand()
    try {
      render(WrapCard, { id: 'c', backdrop: scene('#ff0000'), style: small, text: 'Hi' })
      await expect.poll(() => (by.step(), card().dataset['glassTier'])).toBe('webgl2')
      const c = card()
      const at = { clientX: 170, clientY: 180, bubbles: true, button: 0, pointerId: 3, pointerType: 'mouse' }
      c.dispatchEvent(new PointerEvent('pointerenter', at))
      c.dispatchEvent(new PointerEvent('pointerdown', at))
      expect(by.step()).toBeLessThan(60)
      expect(given['uLight']?.[3]).toBeCloseTo(0.3, 5)
      // No flash, no swell.
      expect(given['uGlow']).toEqual([0, 0, 0, 0])
      expect(c.style.scale).toBe('')
      c.dispatchEvent(new PointerEvent('pointerup', at))
      // The light fades out in a second of frames at most, and the glass rests with it drawn at nothing.
      expect(by.step()).toBeLessThan(30)
      expect(given['uLight']?.[3]).toBe(0)
    } finally {
      by.stop()
    }
  })

  it('passes class, attributes and a bound ref to the div', () => {
    let bound: HTMLDivElement | null = null
    render(WrapCard, {
      id: 'c',
      class: 'mine',
      'aria-label': 'Weather',
      tier: 'css' as const,
      text: 'Hi',
      get ref() {
        return bound
      },
      set ref(node: HTMLDivElement | null) {
        bound = node
      },
    })
    const c = card()
    expect(c.tagName).toBe('DIV')
    expect(c.className).toBe('mine')
    expect(c.getAttribute('aria-label')).toBe('Weather')
    expect(bound).toBe(c)
  })

  it('takes its glass off when it unmounts', async () => {
    render(WrapCard, { id: 'c', backdrop: scene('#ff0000'), style, text: 'Hi' })
    await drawn()
    const c = card()
    expect(c.querySelector('canvas')).not.toBeNull()
    await cleanup()
    expect(c.dataset['glassTier']).toBeUndefined()
    expect(c.querySelector('canvas')).toBeNull()
  })
})

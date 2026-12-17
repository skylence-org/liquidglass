import { defineComponent, h, ref, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassCard } from '../src/index.ts'
import { backdrop, byHand, cleanup, forget, frames, given, mount, unmount } from './support.ts'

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

afterEach(() => {
  cleanup()
  forget()
})

const card = (): HTMLDivElement => {
  const found = document.querySelector<HTMLDivElement>('#c')
  if (found === null) throw new Error('no card')
  return found
}

/** Waits until the card is drawn on the webgl2 tier (the first glass of a page sets WebGL up, which takes a while). */
async function drawn(): Promise<void> {
  await expect.poll(() => card().dataset['glassTier']).toBe('webgl2')
}

const style = { position: 'absolute', left: '100px', top: '100px', width: '200px', height: '200px' }
// The press test draws about thirty frames, so it takes a small card: a draw costs by its pixels.
const small = { ...style, width: '100px', height: '100px' }
const label = (text: string) => () => text

describe('GlassCard', () => {
  it('renders a div that is the glass, on the server and never with a tier', async () => {
    expect(await renderToString(h(GlassCard, null, label('Istanbul')))).toBe(
      '<div data-glass data-glass-card>Istanbul</div>',
    )
    const html = await renderToString(h(GlassCard, { material: 'tinted', tint: 0.3, blur: 0 }, label('Hi')))
    expect(html).toContain('data-glass-material="tinted"')
    expect(html).toContain('--glass-card-tint:30%;--glass-card-tint-dark:30%;--glass-card-blur:0px')
  })

  it("has the card's look of glass.css until it draws: 28 px corners, a clear border, its tint and shadow", async () => {
    await mount(() => h(GlassCard, { id: 'c', style, tier: 'css' }, label('Hi')))
    const s = getComputedStyle(card())
    expect(s.borderTopLeftRadius).toBe('28px')
    expect(s.borderTopWidth).toBe('1px')
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.85)')
    expect(getComputedStyle(card(), '::before').boxShadow).toContain('rgba(0, 0, 0, 0.08)')
  })

  it("draws card glass from the backdrop: the card's own frost, tint and saturation", async () => {
    await mount(() => h(GlassCard, { id: 'c', backdrop: backdrop(), style }, label('Hi')))
    await drawn()
    expect(card().dataset['glassTone']).toBe('light')
    // uBlobLook carries the tint's colour and the card's saturation of 1.5.
    await expect.poll(() => given['uBlobLook']).toEqual([1, 1, 1, 1.5])
    expect(given['uFrost']?.[0]).toBeCloseTo(0.85, 5)
  })

  it('passes tint, blur and optics to the glass', async () => {
    const optics = { saturation: 1, borderAlpha: 0.5, borderColor: '#ff0000' }
    await mount(() => h(GlassCard, { id: 'c', backdrop: backdrop(), tint: 0.3, blur: 0, optics, style }, label('Hi')))
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(given['uBlobLook']).toEqual([1, 1, 1, 1])
    expect(given['uBorderAlpha']).toEqual([0.5])
  })

  it('keeps its glass when the same optics are written with their keys in another order, and makes it again when they change', async () => {
    const optics = ref<object>({ saturation: 1, borderAlpha: 0.5, dark: { tint: 0.4, tintColor: '#202020' } })
    const over = backdrop()
    await mount(() => h(GlassCard, { id: 'c', backdrop: over, optics: { ...optics.value }, style }, label('Hi')))
    await drawn()
    const canvas = card().querySelector('canvas')
    expect(canvas).not.toBeNull()
    optics.value = { dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.5, saturation: 1 }
    await frames(10)
    // The same glass: its canvas was not taken off and made again.
    expect(card().querySelector('canvas')).toBe(canvas)
    optics.value = { dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.25, saturation: 1 }
    await expect.poll(() => card().querySelector('canvas')).not.toBe(canvas)
    await expect.poll(() => given['uBorderAlpha']).toEqual([0.25])
  })

  it('makes the glass again when the tint changes, and its CSS look follows', async () => {
    const tint = ref(0.3)
    await mount(() => h(GlassCard, { id: 'c', backdrop: backdrop(), tint: tint.value, style }, label('Hi')))
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('30%')
    tint.value = 0.6
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.6, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('60%')
  })

  it('never takes the svg tier: css with no backdrop, and css then webgl2 with one', async () => {
    const tiers: (string | undefined)[] = []
    const watch = new MutationObserver((records) => {
      for (const record of records) tiers.push((record.target as HTMLElement).dataset['glassTier'])
    })
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-glass-tier'] })
    const source = ref<HTMLCanvasElement | undefined>(undefined)
    await mount(() => h(GlassCard, { id: 'c', backdrop: source.value, style }, label('Hi')))
    await expect.poll(() => card().dataset['glassTier']).toBe('css')
    // Their card's fallback is tint, blur and saturate: no rim filter.
    expect(getComputedStyle(card()).backdropFilter).not.toContain('url(')
    source.value = backdrop()
    await drawn()
    watch.disconnect()
    expect(tiers).not.toContain('svg')
    expect(tiers.at(-1)).toBe('webgl2')
  })

  it('tinted, draws in its own background colour with no backdrop', async () => {
    const look = { ...style, backgroundColor: '#3b82f6' }
    await mount(() => h(GlassCard, { id: 'c', material: 'tinted', style: look }, label('Hi')))
    await drawn()
    expect(card().dataset['glassMaterial']).toBe('tinted')
    expect(getComputedStyle(card()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect.poll(() => given['uBlobLook']?.map((v) => Math.round(v * 255))).toEqual([59, 130, 246, 383])
  })

  it('takes the light under a press, and does not swell', async () => {
    const by = byHand()
    try {
      await mount(() => h(GlassCard, { id: 'c', backdrop: backdrop(), style: small }, label('Hi')), { settle: false })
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

  it('passes class, style, attributes and a ref to the div', async () => {
    let seen: unknown = null
    await mount(() =>
      h(
        GlassCard,
        {
          id: 'c',
          class: 'mine',
          style: { width: '200px' },
          'aria-label': 'Weather',
          ref: (instance) => {
            seen = (instance as { $el: HTMLElement } | null)?.$el
          },
        },
        label('Hi'),
      ),
    )
    const c = card()
    expect(c.tagName).toBe('DIV')
    expect(c.className).toBe('mine')
    expect(c.style.width).toBe('200px')
    expect(c.getAttribute('aria-label')).toBe('Weather')
    expect(seen).toBe(c)
  })

  it('draws from a backdrop passed as a ref', async () => {
    const OverCanvas = defineComponent({
      setup() {
        const canvas = ref<HTMLCanvasElement | null>(null)
        return (): VNode[] => [
          h('canvas', {
            ref: canvas,
            width: 400,
            height: 400,
            style: { position: 'absolute', left: 0, top: 0, width: '400px', height: '400px', background: '#fff' },
          }),
          h(GlassCard, { id: 'c', backdrop: canvas, style }, label('Hi')),
        ]
      },
    })
    await mount(() => h(OverCanvas))
    await drawn()
    expect(card().dataset['glassTone']).toBe('light')
  })

  it('takes its glass off when it unmounts', async () => {
    await mount(() => h(GlassCard, { id: 'c', backdrop: backdrop(), style }, label('Hi')))
    await drawn()
    const c = card()
    expect(c.querySelector('canvas')).not.toBeNull()
    unmount()
    expect(c.dataset['glassTier']).toBeUndefined()
    expect(c.querySelector('canvas')).toBeNull()
  })
})

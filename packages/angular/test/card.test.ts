import { signal } from '@angular/core'
import { GlassCard } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import {
  backdrop,
  button as card,
  byHand,
  drawn,
  forgetUniforms,
  frames,
  given,
  loadGlassCss,
  removeBackdrops,
  render,
  watchTier,
} from './helpers.ts'

// The material and the card's look, as a page that imports glass.css has them.
beforeAll(loadGlassCss)

afterEach(() => {
  removeBackdrops()
  forgetUniforms()
})

const place = 'position:absolute;left:100px;top:100px;width:200px;height:200px'
// The press test draws about thirty frames, so it takes a small card: a draw costs by its pixels.
const small = 'position:absolute;left:100px;top:100px;width:100px;height:100px'

/** A card over a red canvas, which it is given as its backdrop, with these inputs too. */
const overRed = (inputs = '', fields: Record<string, unknown> = {}, look = place): ReturnType<typeof render> =>
  render(`<div lgGlassCard id="b" [backdrop]="scene" ${inputs} style="${look}">Hi</div>`, [GlassCard], {
    scene: backdrop('#ff0000'),
    ...fields,
  })

describe('GlassCard', () => {
  it('is the div it is put on, with the glass attributes and no tier before it draws', async () => {
    await render('<div lgGlassCard id="b">Istanbul</div>', [GlassCard])
    const c = card()
    expect(c.tagName).toBe('DIV')
    expect(c.dataset['glass']).toBe('')
    expect(c.dataset['glassCard']).toBe('')
    expect(c.dataset['glassMaterial']).toBeUndefined()
    expect(c.textContent).toBe('Istanbul')
    expect(c.hasAttribute('style')).toBe(false)
  })

  it("has the card's look of glass.css until it draws: 28 px corners, a clear border, its tint and shadow", async () => {
    await render(`<div lgGlassCard id="b" [tier]="'css'" style="${place}">Hi</div>`, [GlassCard])
    const s = getComputedStyle(card())
    expect(s.borderTopLeftRadius).toBe('28px')
    expect(s.borderTopWidth).toBe('1px')
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.85)')
    expect(getComputedStyle(card(), '::before').boxShadow).toContain('rgba(0, 0, 0, 0.08)')
  })

  it("draws card glass from the backdrop: the card's own frost, tint and saturation", async () => {
    await overRed()
    await drawn()
    expect(card().dataset['glassTone']).toBe('light')
    // uBlobLook carries the tint's colour and the card's saturation of 1.5.
    await expect.poll(() => given['uBlobLook']).toEqual([1, 1, 1, 1.5])
    expect(given['uFrost']?.[0]).toBeCloseTo(0.85, 5)
  })

  it('passes tint, blur and optics to the glass, and keeps the style of its own', async () => {
    await overRed('[tint]="0.3" [blur]="0" [optics]="optics"', {
      optics: { saturation: 1, borderAlpha: 0.5, borderColor: '#ff0000' },
    })
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(given['uBlobLook']).toEqual([1, 1, 1, 1])
    expect(given['uBorderAlpha']).toEqual([0.5])
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('30%')
    expect(card().style.getPropertyValue('--glass-card-blur')).toBe('0px')
    expect(card().style.width).toBe('200px')
  })

  it('keeps its glass when the same optics are written with their keys in another order, and makes it again when they change', async () => {
    const optics = signal<object>({ saturation: 1, borderAlpha: 0.5, dark: { tint: 0.4, tintColor: '#202020' } })
    const fixture = await overRed('[optics]="optics()"', { optics })
    await drawn()
    const canvas = card().querySelector('canvas')
    expect(canvas).not.toBeNull()
    optics.set({ dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.5, saturation: 1 })
    await fixture.whenStable()
    await frames(10)
    // The same glass: its canvas was not taken off and made again.
    expect(card().querySelector('canvas')).toBe(canvas)
    optics.set({ dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.25, saturation: 1 })
    await fixture.whenStable()
    await expect.poll(() => card().querySelector('canvas')).not.toBe(canvas)
    await expect.poll(() => given['uBorderAlpha']).toEqual([0.25])
  })

  it('makes the glass again when the tint changes, and its CSS look follows', async () => {
    const tint = signal(0.3)
    const fixture = await overRed('[tint]="tint()"', { tint })
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('30%')
    tint.set(0.6)
    await fixture.whenStable()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.6, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('60%')
    expect(card().style.width).toBe('200px')
  })

  it('never takes the svg tier: css with no backdrop, and css then webgl2 with one', async () => {
    const tiers = watchTier('b')
    const scene = signal<HTMLCanvasElement | null>(null)
    const fixture = await render(
      `<div lgGlassCard id="b" [backdrop]="scene()" style="${place}">Hi</div>`,
      [GlassCard],
      { scene },
    )
    await expect.poll(() => card().dataset['glassTier']).toBe('css')
    // Their card's fallback is tint, blur and saturate: no rim filter.
    expect(getComputedStyle(card()).backdropFilter).not.toContain('url(')
    scene.set(backdrop('#ff0000'))
    await fixture.whenStable()
    await drawn()
    expect(tiers()).not.toContain('svg')
    expect(tiers().at(-1)).toBe('webgl2')
  })

  it('tinted, draws in its own background colour with no backdrop', async () => {
    await render(`<div lgGlassCard id="b" [material]="'tinted'" style="${place};background-color:#3b82f6">Hi</div>`, [
      GlassCard,
    ])
    await drawn()
    expect(card().dataset['glassMaterial']).toBe('tinted')
    expect(getComputedStyle(card()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect.poll(() => given['uBlobLook']?.map((v) => Math.round(v * 255))).toEqual([59, 130, 246, 383])
  })

  it('takes the light under a press, and does not swell', async () => {
    const by = byHand()
    try {
      await overRed('', {}, small)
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

  it('leaves class, style, attributes and events to the div, which a template reference reads', async () => {
    const seen: unknown[] = []
    await render(
      `<div lgGlassCard #ref id="b" class="mine" style="width:200px" aria-label="Weather" (click)="clicked(ref)">Hi</div>`,
      [GlassCard],
      { clicked: (ref: unknown) => seen.push(ref) },
    )
    const c = card()
    expect(c.className).toBe('mine')
    expect(c.style.width).toBe('200px')
    expect(c.getAttribute('aria-label')).toBe('Weather')
    c.click()
    expect(seen).toHaveLength(1)
    expect(seen[0]).toBeInstanceOf(GlassCard)
  })

  it('takes its glass off when it is destroyed', async () => {
    const fixture = await overRed()
    await drawn()
    const c = card()
    expect(c.querySelector('canvas')).not.toBeNull()
    fixture.destroy()
    expect(c.dataset['glassTier']).toBeUndefined()
    expect(c.querySelector('canvas')).toBeNull()
  })
})

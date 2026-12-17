import { createElement, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassCard } from './card.tsx'
import { frames } from './test-helpers.ts'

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
let root: Root | null = null
let host: HTMLElement | null = null
let scene: HTMLCanvasElement | null = null

/** Renders into the root and returns once React has committed (and its effects have run), not later. */
function commit(node: ReactNode): void {
  flushSync(() => {
    root?.render(node)
  })
}

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  commit(node)
  await frames()
}

/** Four squares at the top left of the page, for the card to draw from. */
function backdrop(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 400
  canvas.height = 400
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:400px;height:400px'
  const ctx = canvas.getContext('2d')
  for (const [x, y, colour] of [
    [0, 0, '#ff0000'],
    [200, 0, '#00ff00'],
    [0, 200, '#0000ff'],
    [200, 200, '#ffff00'],
  ] as const) {
    if (ctx === null) break
    ctx.fillStyle = colour
    ctx.fillRect(x, y, 200, 200)
  }
  document.body.append(canvas)
  scene = canvas
  return canvas
}

/** What the glass shader was last given, by uniform name: the spy is set before any glass draws. */
const given: Record<string, number[]> = {}
{
  const P = WebGL2RenderingContext.prototype
  const names = new WeakMap<WebGLUniformLocation, string>()
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  // oxlint-disable-next-line typescript/unbound-method
  const set1 = P.uniform1f
  // oxlint-disable-next-line typescript/unbound-method
  const set4 = P.uniform4fv
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  P.uniform1f = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: number) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) given[name] = [value]
    set1.call(this, at, value)
  }
  P.uniform4fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) given[name] = [...value]
    set4.call(this, at, value)
  }
}

const card = (): HTMLDivElement => {
  const found = document.querySelector<HTMLDivElement>('#c')
  if (found === null) throw new Error('no card')
  return found
}

/** Waits until the card is drawn on the webgl2 tier. */
async function drawn(): Promise<void> {
  await expect.poll(() => card().dataset['glassTier']).toBe('webgl2')
}
/**
 * The page's frames, run by hand: each `step` runs the frames the glass has asked for, 1/30 s of a
 * clock of its own apart, until it asks for none (the glass at rest). Glass steps by the time between
 * two frames, 1/30 s at most, so a frame of 1/30 s is its longest step and the fewest draws: on a slow machine
 * (a software GL under load) every draw costs, and a wait of so many seconds for its light to fade is a wait
 * on the machine. The clock never runs behind the page's own, so a frame the page ran itself is not stepped back.
 * A step runs 90 frames at most: a glass that does not rest fails the test on its count, not on its timeout.
 */
function byHand(): { step(): number; stop(): void } {
  // Kept to be called with the window as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const real = window.requestAnimationFrame
  let queue: FrameRequestCallback[] = []
  let now = performance.now()
  window.requestAnimationFrame = (callback) => queue.push(callback)
  return {
    step() {
      let ran = 0
      while (queue.length > 0 && ran < 90) {
        const due = queue
        queue = []
        now = Math.max(now + 1000 / 30, performance.now())
        for (const callback of due) callback(now)
        ran++
      }
      return ran
    },
    // What was still asked for goes to the real frames, so the loop is not left waiting for one that never comes.
    stop() {
      window.requestAnimationFrame = real
      for (const callback of queue) real.call(window, callback)
      queue = []
    },
  }
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  scene?.remove()
  root = null
  host = null
  scene = null
  for (const key of Object.keys(given)) delete given[key]
})

const style = { position: 'absolute', left: 100, top: 100, width: 200, height: 200 } as const
// The press test draws about thirty frames, so it takes a small card: a draw costs by its pixels.
const small = { ...style, width: 100, height: 100 } as const

describe('GlassCard', () => {
  it('renders a div that is the glass, on the server and never with a tier', () => {
    expect(renderToString(createElement(GlassCard, null, 'Istanbul'))).toBe(
      '<div data-glass="" data-glass-card="">Istanbul</div>',
    )
    const html = renderToString(createElement(GlassCard, { material: 'tinted', tint: 0.3, blur: 0 }, 'Hi'))
    expect(html).toContain('data-glass-material="tinted"')
    expect(html).toContain('--glass-card-tint:30%;--glass-card-tint-dark:30%;--glass-card-blur:0px')
  })

  it("has the card's look of glass.css until it draws: 28 px corners, a clear border, its tint and shadow", async () => {
    await render(createElement(GlassCard, { id: 'c', style, tier: 'css' }, 'Hi'))
    const c = card()
    const s = getComputedStyle(c)
    expect(s.borderTopLeftRadius).toBe('28px')
    expect(s.borderTopWidth).toBe('1px')
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.85)')
    expect(getComputedStyle(c, '::before').boxShadow).toContain('rgba(0, 0, 0, 0.08)')
  })

  it("draws card glass from the backdrop: the card's own frost, tint and saturation", async () => {
    await render(createElement(GlassCard, { id: 'c', backdrop: backdrop(), style }, 'Hi'))
    await drawn()
    expect(card().dataset['glassTone']).toBe('light')
    // uBlobLook carries the tint's colour and the card's saturation of 1.5.
    await expect.poll(() => given['uBlobLook']).toEqual([1, 1, 1, 1.5])
    expect(given['uFrost']?.[0]).toBeCloseTo(0.85, 5)
    // A 3 px frost, in design units of 200 / 120 px.
    expect(given['uFrostBlur']?.[0]).toBeCloseTo(1.8, 5)
  })

  it('passes tint, blur and optics to the glass', async () => {
    const optics = { saturation: 1, borderAlpha: 0.5, borderColor: '#ff0000' }
    await render(createElement(GlassCard, { id: 'c', backdrop: backdrop(), tint: 0.3, blur: 0, optics, style }, 'Hi'))
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(given['uFrostBlur']).toEqual([0])
    expect(given['uBlobLook']).toEqual([1, 1, 1, 1])
    expect(given['uBorderAlpha']).toEqual([0.5])
  })

  it('keeps its glass when the same optics are written with their keys in another order', async () => {
    const first = { saturation: 1, borderAlpha: 0.5, dark: { tint: 0.4, tintColor: '#202020' } }
    const again = { dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.5, saturation: 1 }
    await render(createElement(GlassCard, { id: 'c', backdrop: backdrop(), optics: first, style }, 'Hi'))
    await drawn()
    const canvas = card().querySelector('canvas')
    expect(canvas).not.toBeNull()
    commit(createElement(GlassCard, { id: 'c', backdrop: scene, optics: again, style }, 'Hi'))
    await frames(10)
    // The same glass: its canvas was not taken off and made again.
    expect(card().querySelector('canvas')).toBe(canvas)
    commit(createElement(GlassCard, { id: 'c', backdrop: scene, optics: { ...again, borderAlpha: 0.25 }, style }, 'Hi'))
    await expect.poll(() => card().querySelector('canvas')).not.toBe(canvas)
  })

  it('never takes the svg tier: css with no backdrop, and css then webgl2 with one', async () => {
    const tiers: (string | undefined)[] = []
    const watch = new MutationObserver((records) => {
      for (const record of records) tiers.push((record.target as HTMLElement).dataset['glassTier'])
    })
    host = document.createElement('div')
    document.body.append(host)
    watch.observe(host, { subtree: true, attributes: true, attributeFilter: ['data-glass-tier'] })
    root = createRoot(host)
    commit(createElement(GlassCard, { id: 'c', style }, 'Hi'))
    await expect.poll(() => card().dataset['glassTier']).toBe('css')
    // Their card's fallback is tint, blur and saturate: no rim filter.
    expect(getComputedStyle(card()).backdropFilter).not.toContain('url(')
    commit(createElement(GlassCard, { id: 'c', backdrop: backdrop(), style }, 'Hi'))
    await drawn()
    watch.disconnect()
    expect(tiers).not.toContain('svg')
    expect(tiers.at(-1)).toBe('webgl2')
  })

  it('tinted, draws in its own background colour with no backdrop', async () => {
    const look = { ...style, backgroundColor: '#3b82f6' }
    await render(createElement(GlassCard, { id: 'c', material: 'tinted', style: look }, 'Hi'))
    await drawn()
    expect(card().dataset['glassMaterial']).toBe('tinted')
    expect(getComputedStyle(card()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect.poll(() => given['uBlobLook']?.map((v) => Math.round(v * 255))).toEqual([59, 130, 246, 383])
  })

  it('takes the light under a press, and does not swell', async () => {
    const by = byHand()
    try {
      host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      commit(createElement(GlassCard, { id: 'c', backdrop: backdrop(), style: small }, 'Hi'))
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

  it('takes its glass off when it unmounts', async () => {
    await render(createElement(Kept))
    await drawn()
    const c = card()
    expect(c.querySelector('canvas')).not.toBeNull()
    root?.unmount()
    root = null
    expect(c.dataset['glassTier']).toBeUndefined()
    expect(c.querySelector('canvas')).toBeNull()
  })
})

/** A card with a ref of its own, over a backdrop it is given as a ref. */
function Kept(): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ref = useRef<HTMLDivElement>(null)
  return createElement(
    'div',
    null,
    createElement('canvas', { ref: canvas, width: 400, height: 400, style: { position: 'absolute', left: 0, top: 0 } }),
    createElement(GlassCard, { id: 'c', ref, backdrop: canvas, style }, 'Hi'),
  )
}

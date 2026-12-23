import { createSignal } from 'solid-js'
import { hydrate } from 'solid-js/web'
import { commands } from 'vite-plus/test/browser'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassCard } from '../src/card.tsx'
import { byHand, cleanup, forget, frames, given, loadGlassCss, mount, scene, unmount } from './helpers.ts'

type Server = {
  renderServer: (component: 'GlassCard', props: Record<string, unknown>, text: string) => Promise<string>
}

beforeAll(loadGlassCss)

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

const place = { position: 'absolute', left: '100px', top: '100px', width: '200px', height: '200px' } as const
// The press test draws about thirty frames, so it takes a small card: a draw costs by its pixels.
const small = { ...place, width: '100px', height: '100px' } as const

describe('GlassCard', () => {
  it('renders a div that is the glass on the server, and never a tier', async () => {
    const html = await (commands as unknown as Server).renderServer('GlassCard', { class: 'x' }, 'Istanbul')
    expect(html).toContain('data-glass=""')
    expect(html).toContain('data-glass-card=""')
    expect(html).toContain('Istanbul')
    expect(html).not.toContain('data-glass-tier')
    expect(html).not.toContain('style=')
    const tinted = await (commands as unknown as Server).renderServer(
      'GlassCard',
      { material: 'tinted', tint: 0.3, blur: 0 },
      'Hi',
    )
    expect(tinted).toContain('data-glass-material="tinted"')
    expect(tinted).toMatch(/--glass-card-tint:\s?30%;\s?--glass-card-tint-dark:\s?30%;\s?--glass-card-blur:\s?0px/u)
  })

  it('hydrates the server markup, then adds the tier', async () => {
    const markup = await (commands as unknown as Server).renderServer('GlassCard', { id: 'c' }, 'Hello')
    Object.assign(window, { _$HY: { events: [], completed: new WeakSet(), r: {} } })
    const host = document.createElement('div')
    host.innerHTML = markup
    document.body.append(host)
    const server = host.querySelector('#c')
    const dispose = hydrate(() => <GlassCard id="c">Hello</GlassCard>, host)
    await expect.poll(() => host.querySelector<HTMLElement>('#c')?.dataset['glassTier']).toBe('css')
    // The element the server sent is the one on the page: nothing was thrown away and rebuilt.
    expect(host.querySelector('#c')).toBe(server)
    dispose()
    host.remove()
  })

  it("has the card's look of glass.css until it draws: 28 px corners, a clear border, its tint and shadow", async () => {
    await mount(() => (
      <GlassCard id="c" style={place} tier="css">
        Hi
      </GlassCard>
    ))
    const s = getComputedStyle(card())
    expect(s.borderTopLeftRadius).toBe('28px')
    expect(s.borderTopWidth).toBe('1px')
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.85)')
    expect(getComputedStyle(card(), '::before').boxShadow).toContain('rgba(0, 0, 0, 0.08)')
  })

  it("draws card glass from the backdrop: the card's own frost, tint and saturation", async () => {
    const backdrop = scene('#ff0000', 400, 400)
    await mount(() => (
      <GlassCard id="c" backdrop={backdrop} style={place}>
        Hi
      </GlassCard>
    ))
    await drawn()
    expect(card().dataset['glassTone']).toBe('light')
    // uBlobLook carries the tint's colour and the card's saturation of 1.5.
    await expect.poll(() => given['uBlobLook']).toEqual([1, 1, 1, 1.5])
    expect(given['uFrost']?.[0]).toBeCloseTo(0.85, 5)
  })

  it('passes tint, blur and optics to the glass', async () => {
    const backdrop = scene('#ff0000', 400, 400)
    const optics = { saturation: 1, borderAlpha: 0.5, borderColor: '#ff0000' }
    await mount(() => (
      <GlassCard id="c" backdrop={backdrop} tint={0.3} blur={0} optics={optics} style={place}>
        Hi
      </GlassCard>
    ))
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(given['uBlobLook']).toEqual([1, 1, 1, 1])
    expect(given['uBorderAlpha']).toEqual([0.5])
  })

  it('keeps its glass when the same optics are written with their keys in another order, and makes it again when they change', async () => {
    const backdrop = scene('#ff0000', 400, 400)
    const [optics, setOptics] = createSignal<object>({
      saturation: 1,
      borderAlpha: 0.5,
      dark: { tint: 0.4, tintColor: '#202020' },
    })
    await mount(() => (
      <GlassCard id="c" backdrop={backdrop} optics={{ ...optics() }} style={place}>
        Hi
      </GlassCard>
    ))
    await drawn()
    const canvas = card().querySelector('canvas')
    expect(canvas).not.toBeNull()
    setOptics({ dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.5, saturation: 1 })
    await frames(10)
    // The same glass: its canvas was not taken off and made again.
    expect(card().querySelector('canvas')).toBe(canvas)
    setOptics({ dark: { tintColor: '#202020', tint: 0.4 }, borderAlpha: 0.25, saturation: 1 })
    await expect.poll(() => card().querySelector('canvas')).not.toBe(canvas)
    await expect.poll(() => given['uBorderAlpha']).toEqual([0.25])
  })

  it('makes the glass again when the tint changes, and its CSS look follows', async () => {
    const backdrop = scene('#ff0000', 400, 400)
    const [tint, setTint] = createSignal(0.3)
    await mount(() => (
      <GlassCard id="c" backdrop={backdrop} tint={tint()} style={place}>
        Hi
      </GlassCard>
    ))
    await drawn()
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.3, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('30%')
    expect(card().style.width).toBe('200px')
    setTint(0.6)
    await expect.poll(() => given['uFrost']?.[0]).toBeCloseTo(0.6, 5)
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('60%')
  })

  it('keeps its canvas when its text changes', async () => {
    const backdrop = scene('#ff0000', 400, 400)
    const [text, setText] = createSignal('Rain')
    await mount(() => (
      <GlassCard id="c" backdrop={backdrop} style={place}>
        {text()}
      </GlassCard>
    ))
    await drawn()
    const canvas = card().querySelector('canvas[data-glass-canvas]')
    expect(canvas).not.toBeNull()
    setText('Sun')
    expect(card().textContent).toBe('Sun')
    expect(card().querySelector('canvas[data-glass-canvas]')).toBe(canvas)
  })

  it('takes a style given as a string', async () => {
    await mount(() => (
      <GlassCard id="c" tint={0.5} style="width: 220px" tier="css">
        Hi
      </GlassCard>
    ))
    expect(card().style.width).toBe('220px')
    expect(card().style.getPropertyValue('--glass-card-tint')).toBe('50%')
  })

  it('never takes the svg tier: css with no backdrop, and css then webgl2 with one', async () => {
    const tiers: (string | undefined)[] = []
    const watch = new MutationObserver((records) => {
      for (const record of records) tiers.push((record.target as HTMLElement).dataset['glassTier'])
    })
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-glass-tier'] })
    const [source, setSource] = createSignal<HTMLCanvasElement>()
    await mount(() => (
      <GlassCard id="c" backdrop={source} style={place}>
        Hi
      </GlassCard>
    ))
    await expect.poll(() => card().dataset['glassTier']).toBe('css')
    // Their card's fallback is tint, blur and saturate: no rim filter.
    expect(getComputedStyle(card()).backdropFilter).not.toContain('url(')
    setSource(scene('#ff0000', 400, 400))
    await drawn()
    watch.disconnect()
    expect(tiers).not.toContain('svg')
    expect(tiers.at(-1)).toBe('webgl2')
  })

  it('tinted, draws in its own background colour with no backdrop', async () => {
    await mount(() => (
      <GlassCard id="c" material="tinted" style={{ ...place, 'background-color': '#3b82f6' }}>
        Hi
      </GlassCard>
    ))
    await drawn()
    expect(card().dataset['glassMaterial']).toBe('tinted')
    expect(getComputedStyle(card()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect.poll(() => given['uBlobLook']?.map((v) => Math.round(v * 255))).toEqual([59, 130, 246, 383])
  })

  it('takes the light under a press, and does not swell', async () => {
    const by = byHand()
    try {
      const backdrop = scene('#ff0000', 400, 400)
      await mount(
        () => (
          <GlassCard id="c" backdrop={backdrop} style={small}>
            Hi
          </GlassCard>
        ),
        { settle: false },
      )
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

  it('passes class, attributes, a style and a ref to the div', async () => {
    let seen: HTMLDivElement | undefined
    await mount(() => (
      <GlassCard
        id="c"
        class="mine"
        style={{ width: '200px' }}
        aria-label="Weather"
        ref={(node) => {
          seen = node
        }}
      >
        Hi
      </GlassCard>
    ))
    const c = card()
    expect(c.tagName).toBe('DIV')
    expect(c.className).toBe('mine')
    expect(c.style.width).toBe('200px')
    expect(c.getAttribute('aria-label')).toBe('Weather')
    expect(seen).toBe(c)
  })

  it('takes its glass off when it unmounts', async () => {
    const backdrop = scene('#ff0000', 400, 400)
    await mount(() => (
      <GlassCard id="c" backdrop={backdrop} style={place}>
        Hi
      </GlassCard>
    ))
    await drawn()
    const c = card()
    expect(c.querySelector('canvas')).not.toBeNull()
    unmount()
    expect(c.dataset['glassTier']).toBeUndefined()
    expect(c.querySelector('canvas')).toBeNull()
  })
})

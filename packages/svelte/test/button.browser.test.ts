import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import OverCanvas from './fixtures/OverCanvas.svelte'
import WrapButton from './fixtures/WrapButton.svelte'
import { byHand, cleanup, frames, given, render, scene } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

// The material and the button's look, as a page that imports glass.css has them.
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

const button = (): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>('#b')
  if (found === null) throw new Error('no button')
  return found
}

/** Waits until the button is drawn on the webgl2 tier (the first glass of a page sets WebGL up, which takes a while). */
async function drawn(): Promise<void> {
  await expect.poll(() => button().dataset['glassTier']).toBe('webgl2')
}

const style = 'position: absolute; left: 20px; top: 40px'

describe('GlassButton', () => {
  it('tinted, draws in its own background colour with no backdrop, and hides its own fill', async () => {
    render(WrapButton, {
      id: 'b',
      material: 'tinted',
      style: `${style}; background-color: #3b82f6; color: #fff`,
      text: 'Save',
    })
    await drawn()
    const b = button()
    expect(b.dataset['glassMaterial']).toBe('tinted')
    expect(b.dataset['glassTone']).toBeUndefined()
    expect(b.querySelector('canvas')).not.toBeNull()
    const s = getComputedStyle(b)
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.borderTopWidth).toBe('0px')
    // uBlobLook carries the glass's own colour (and a saturation of 1).
    await expect.poll(() => given['uBlobLook']?.map((v) => Math.round(v * 255))).toEqual([59, 130, 246, 255])
  })

  it('follows a pointer that holds it and drags away, and swings back when let go', async () => {
    render(WrapButton, { id: 'b', backdrop: scene(), style, text: 'Play' })
    await drawn()
    const b = button()
    const { right, top, height } = b.getBoundingClientRect()
    const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 7 }
    b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
    b.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: right + 36, pointerType: 'mouse' }))
    await expect.poll(() => Number(b.style.translate.split('px')[0])).toBeGreaterThan(2)
    // Stretched along the pull: wider than it is tall.
    const [sx = 1, sy = 1] = b.style.scale.split(' ').map(Number)
    expect(sx).toBeGreaterThan(sy)
    b.dispatchEvent(new PointerEvent('pointerup', { ...at, clientX: right + 36, pointerType: 'mouse' }))
    await expect.poll(() => b.style.translate, { timeout: 6000 }).toBe('')
  })

  it('stays in its place with pull={false}', async () => {
    render(WrapButton, { id: 'b', backdrop: scene(), pull: false, style, text: 'Play' })
    await drawn()
    const b = button()
    const { right, top, height } = b.getBoundingClientRect()
    const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 7 }
    b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
    b.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: right + 36, pointerType: 'mouse' }))
    await frames(20)
    expect(b.style.translate).toBe('')
    b.dispatchEvent(new PointerEvent('pointerup', { ...at, clientX: right + 36, pointerType: 'mouse' }))
  })

  it('passes class, style, onclick, type and bind:ref to the button', async () => {
    let clicks = 0
    const props = reactive<{ ref: HTMLButtonElement | null } & Record<string, unknown>>({
      ref: null,
      id: 'b',
      class: 'mine',
      style: 'width: 200px',
      type: 'submit',
      text: 'Save',
      onclick: () => {
        clicks++
      },
    })
    render(WrapButton, props)
    await expect.poll(() => props.ref).not.toBeNull()
    const b = button()
    expect(b.tagName).toBe('BUTTON')
    expect(b.className).toBe('mine')
    expect(b.style.width).toBe('200px')
    expect(b.type).toBe('submit')
    expect(props.ref).toBe(b)
    b.click()
    expect(clicks).toBe(1)
  })

  it('is a button of type button that is the glass, with the label as its text', () => {
    render(WrapButton, { id: 'b', size: 'xl', text: 'Play' })
    const b = button()
    expect(b.tagName).toBe('BUTTON')
    expect(b.type).toBe('button')
    expect(b.dataset['glass']).toBe('')
    expect(b.dataset['glassButton']).toBe('')
    expect(b.dataset['glassSize']).toBe('xl')
    expect(b.dataset['glassMaterial']).toBeUndefined()
    expect(b.textContent.trim()).toBe('Play')
  })

  it('puts the icon at the end unless told otherwise, and at the start when asked', () => {
    render(WrapButton, { id: 'b', withIcon: true, text: 'Next' })
    expect(button().lastElementChild?.tagName).toBe('svg')
    expect(button().textContent.trim()).toBe('Next')
    render(WrapButton, { id: 'c', withIcon: true, iconPosition: 'start', text: 'Back' })
    const c = document.querySelector<HTMLButtonElement>('#c')
    expect(c?.firstElementChild?.tagName).toBe('svg')
  })

  it('has the look of glass.css: a pill, its size, a pointer cursor and no UA border or font', () => {
    document.body.style.fontFamily = 'Georgia'
    render(WrapButton, { id: 'b', size: 'xl', text: 'Play' })
    const s = getComputedStyle(button())
    expect(s.paddingLeft).toBe('32px')
    expect(s.fontSize).toBe('18px')
    expect(s.fontWeight).toBe('600')
    expect(s.fontFamily).toBe('Georgia')
    expect(s.cursor).toBe('pointer')
    expect(s.display).toBe('inline-flex')
    expect(s.borderTopWidth).toBe('1px')
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0.1)')
    expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.6)')
    expect(s.borderTopLeftRadius).toBe('9999px')
  })

  it('draws from a backdrop set by bind:this, and its text follows the tone of the glass', async () => {
    render(OverCanvas, {})
    await drawn()
    const b = button()
    expect(b.dataset['glassTone']).toBe('light')
    const s = getComputedStyle(b)
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('swells under the mouse, by default', async () => {
    render(WrapButton, { id: 'b', backdrop: scene(), style, text: 'Play' })
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(button().style.scale)).toBeGreaterThan(1)
  })

  it('stays still with interactive={false}', async () => {
    render(WrapButton, { id: 'b', backdrop: scene(), interactive: false, style, text: 'Play' })
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await frames(20)
    expect(button().style.scale).toBe('')
  })

  for (const [key, name] of [
    [' ', 'Space'],
    ['Enter', 'Enter'],
  ] as const) {
    it(`lights up while ${name} is held on the focused button, and lets go when it is up`, async () => {
      // The frames are run by hand, not waited for: on CI's software GL the light (1/30 s a frame at most) is still
      // fading when a wait of so many seconds is up. See `byHand` in helpers.ts.
      const by = byHand()
      try {
        render(WrapButton, { id: 'b', backdrop: scene(), style, text: 'Play' })
        await expect.poll(() => (by.step(), button().dataset['glassTier'])).toBe('webgl2')
        const b = button()
        b.focus()
        expect(document.activeElement).toBe(b)
        b.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
        expect(by.step()).toBeLessThan(90)
        expect(Number(given['uGlow']?.[3])).toBeGreaterThan(0)
        expect(given['uLight']?.[3]).toBeCloseTo(0.3, 2)
        b.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
        expect(by.step()).toBeLessThan(90)
        expect(given['uGlow']).toEqual([0, 0, 0, 0])
        expect(given['uLight']?.[3]).toBe(0)
      } finally {
        by.stop()
      }
    })
  }

  it('never presses while disabled: no swell, no flash, no light', async () => {
    render(WrapButton, { id: 'b', backdrop: scene(), disabled: true, style, text: 'Play' })
    await drawn()
    const b = button()
    expect(given['uGlow']).toEqual([0, 0, 0, 0])
    expect(getComputedStyle(b).cursor).toBe('not-allowed')
    const { left, top, width, height } = b.getBoundingClientRect()
    const at = { clientX: left + width / 2, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 1 }
    b.dispatchEvent(new PointerEvent('pointerenter', { ...at, pointerType: 'mouse' }))
    b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
    b.focus()
    b.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    await frames(20)
    expect(b.style.scale).toBe('')
    expect(given['uGlow']).toEqual([0, 0, 0, 0])
    expect(given['uLight']?.[3]).toBe(0)
    b.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerType: 'mouse' }))
  })
})

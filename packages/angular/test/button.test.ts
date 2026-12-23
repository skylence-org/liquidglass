import { GlassButton, GlassDirective } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import {
  backdrop,
  button,
  byHand,
  children,
  drawn,
  forgetUniforms,
  frames,
  given,
  loadGlassCss,
  removeBackdrops,
  render,
  watchTier,
} from './helpers.ts'

// The material and the button's look, as a page that imports glass.css has them.
beforeAll(loadGlassCss)

afterEach(() => {
  removeBackdrops()
  document.body.style.fontFamily = ''
  forgetUniforms()
})

const place = 'position:absolute;left:20px;top:40px'

/** A button over a green canvas, which it is given as its backdrop, with these inputs too. */
const overGreen = (inputs = ''): ReturnType<typeof render> =>
  render(`<button lgGlassButton id="b" [backdrop]="scene" ${inputs} style="${place}">Play</button>`, [GlassButton], {
    scene: backdrop(),
  })

/** Holds the button and drags it 40 px to the right; the returned function lets go. */
function drag(b: HTMLElement): () => void {
  const { right, top, height } = b.getBoundingClientRect()
  const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 7 }
  b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
  b.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: right + 36, pointerType: 'mouse' }))
  return () => {
    b.dispatchEvent(new PointerEvent('pointerup', { ...at, clientX: right + 36, pointerType: 'mouse' }))
  }
}

describe('GlassButton', () => {
  it('is the button it is put on, of type button, with the glass attributes', async () => {
    await render(`<button lgGlassButton id="b" [size]="'xl'">Play</button>`, [GlassButton])
    const b = button()
    expect(b.tagName).toBe('BUTTON')
    expect(b.getAttribute('type')).toBe('button')
    expect(b.dataset['glass']).toBe('')
    expect(b.dataset['glassButton']).toBe('')
    expect(b.dataset['glassSize']).toBe('xl')
    expect(b.dataset['glassMaterial']).toBeUndefined()
  })

  it('tinted, draws in its own background colour with no backdrop, and hides its own fill', async () => {
    await render(
      `<button lgGlassButton id="b" [material]="'tinted'" style="${place};background-color:#3b82f6;color:#fff">Save</button>`,
      [GlassButton],
    )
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
    await overGreen()
    await drawn()
    const b = button()
    const release = drag(b)
    await expect.poll(() => Number(b.style.translate.split('px')[0])).toBeGreaterThan(2)
    // Stretched along the pull: wider than it is tall.
    const [sx = 1, sy = 1] = b.style.scale.split(' ').map(Number)
    expect(sx).toBeGreaterThan(sy)
    release()
    await expect.poll(() => b.style.translate, { timeout: 6000 }).toBe('')
  })

  it('stays in its place with [pull]="false"', async () => {
    await overGreen('[pull]="false"')
    await drawn()
    const b = button()
    const release = drag(b)
    await frames(20)
    expect(b.style.translate).toBe('')
    release()
  })

  it('leaves class, style, type and events to the button, which a template reference reads', async () => {
    const seen: unknown[] = []
    await render(
      `<form (submit)="$event.preventDefault()">
        <button lgGlassButton #ref id="b" class="mine" style="width:200px" type="submit" (click)="clicked(ref)">Save</button>
      </form>`,
      [GlassButton],
      { clicked: (ref: unknown) => seen.push(ref) },
    )
    const b = button() as HTMLButtonElement
    expect(b.tagName).toBe('BUTTON')
    expect(b.className).toBe('mine')
    expect(b.style.width).toBe('200px')
    expect(b.type).toBe('submit')
    b.click()
    expect(seen).toHaveLength(1)
    // On an element with a component, a template reference is the component: GlassButton itself.
    expect(seen[0]).toBeInstanceOf(GlassButton)
  })

  it('puts the icon at the end unless told otherwise, and at the start when told', async () => {
    await render(
      `<button lgGlassButton id="b"><svg lgIcon></svg>Next</button>
        <button lgGlassButton id="s" iconPosition="start">Back<svg lgIcon></svg></button>`,
      [GlassButton],
    )
    expect(children(button())).toEqual(['#text', 'svg'])
    expect(button().textContent).toBe('Next')
    expect(children(document.querySelector('#s'))).toEqual(['svg', '#text'])
    expect(document.querySelector('#s')?.textContent).toBe('Back')
  })

  it('has the look of glass.css: a pill, its size, a pointer cursor and no UA border or font', async () => {
    document.body.style.fontFamily = 'Georgia'
    await render('<button lgGlassButton id="b" size="xl">Play</button>', [GlassButton])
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

  it('draws from a backdrop given as a template reference, and its text follows the tone of the glass', async () => {
    const tiers = watchTier('b')
    await render(
      `<canvas #scene width="300" height="200"
          style="position:absolute;left:0;top:0;width:300px;height:200px;background:#fff"></canvas>
        <button lgGlassButton id="b" [backdrop]="scene" style="${place}">Play</button>`,
      [GlassButton],
    )
    await drawn()
    // One glass, made with the backdrop: never a first one without it that is then taken off.
    expect(tiers()).toEqual([null, 'svg', 'webgl2'])
    const b = button()
    expect(b.dataset['glassTone']).toBe('light')
    const s = getComputedStyle(b)
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('swells under the mouse, by default', async () => {
    await overGreen()
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(button().style.scale)).toBeGreaterThan(1)
  })

  it('stays still with [interactive]="false"', async () => {
    await overGreen('[interactive]="false"')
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
        await overGreen()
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
    await overGreen('disabled')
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

  it('takes its glass off when it is destroyed', async () => {
    const fixture = await overGreen()
    await drawn()
    const b = button()
    fixture.destroy()
    expect(b.dataset['glassTier']).toBeUndefined()
    expect(b.querySelector('canvas')).toBeNull()
  })
})

describe('GlassDirective', () => {
  it('makes a link of your own a glass button, with the same look and the same swell', async () => {
    await render(
      `<a lgGlass id="b" href="#docs" data-glass data-glass-button data-glass-size="lg"
        [backdrop]="scene" [interactive]="true" style="${place}">Read the docs</a>`,
      [GlassDirective],
      { scene: backdrop() },
    )
    await drawn()
    const link = button()
    expect(link.tagName).toBe('A')
    expect(getComputedStyle(link).height).toBe('48px')
    link.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(link.style.scale)).toBeGreaterThan(1)
  })
})

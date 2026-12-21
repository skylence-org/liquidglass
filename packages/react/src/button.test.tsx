import { createElement, Fragment, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassButton } from './button.tsx'
import { byHand, frames } from './test-helpers.ts'
import { useGlass } from './use-glass.ts'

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
let root: Root | null = null
let host: HTMLElement | null = null
let scene: HTMLCanvasElement | null = null

async function render(node: ReactNode): Promise<HTMLElement> {
  host = document.createElement('div')
  document.body.append(host)
  const mounted = createRoot(host)
  root = mounted
  // Returns once React has committed and run its effects, not later.
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
  return host
}

/** A green canvas at the top left of the page, for the glass to draw from. */
function backdrop(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 300
  canvas.height = 200
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:300px;height:200px'
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    ctx.fillStyle = '#00ff00'
    ctx.fillRect(0, 0, 300, 200)
  }
  document.body.append(canvas)
  scene = canvas
  return canvas
}

/**
 * What the glass shader was last given, by uniform name (the flash is uGlow, the light under a
 * press uLight). Every glass of the page shares one program, which looks its uniforms up once: the
 * spy is set before any glass draws and stays for the whole file.
 */
const given: Record<string, number[]> = {}
{
  const P = WebGL2RenderingContext.prototype
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  // oxlint-disable-next-line typescript/unbound-method
  const set = P.uniform4fv
  const names = new WeakMap<WebGLUniformLocation, string>()
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  P.uniform4fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) given[name] = [...value]
    set.call(this, at, value)
  }
}

/** Waits until the button is drawn on the webgl2 tier (the first glass of a page sets WebGL up, which takes a while). */
async function drawn(): Promise<void> {
  await expect.poll(() => button().dataset['glassTier']).toBe('webgl2')
  expect(button().dataset['glassTier']).toBe('webgl2')
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  scene?.remove()
  root = null
  host = null
  scene = null
  document.body.style.fontFamily = ''
  for (const key of Object.keys(given)) delete given[key]
})

const button = (): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>('#b')
  if (found === null) throw new Error('no button')
  return found
}

const style = { position: 'absolute', left: 20, top: 40 } as const

describe('GlassButton', () => {
  it('renders a button of type button that is the glass, on the server and never with a tier', () => {
    const html = renderToString(createElement(GlassButton, { size: 'xl' }, 'Play'))
    expect(html).toBe('<button data-glass="" data-glass-button="" data-glass-size="xl" type="button">Play</button>')
    const tinted = renderToString(createElement(GlassButton, { material: 'tinted' }, 'Save'))
    expect(tinted).toContain('data-glass-material="tinted"')
  })

  it('tinted, draws in its own background colour with no backdrop, and hides its own fill', async () => {
    const look = { ...style, backgroundColor: '#3b82f6', color: '#fff' }
    await render(createElement(GlassButton, { id: 'b', material: 'tinted', style: look }, 'Save'))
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

  it('shows the keyboard its focus ring once it draws, tinted too: an outline, which drawn glass does not hide', async () => {
    const look = { ...style, backgroundColor: '#3b82f6', color: '#fff' }
    await render(createElement(GlassButton, { id: 'b', material: 'tinted', style: look }, 'Save'))
    await drawn()
    await userEvent.keyboard('{Tab}')
    expect(button().matches(':focus-visible')).toBe(true)
    const s = getComputedStyle(button())
    expect([s.outlineStyle, s.outlineWidth, s.outlineColor]).toEqual(['solid', '2px', 'rgb(50, 145, 255)'])
  })

  it('follows a pointer that holds it and drags away, and swings back when let go', async () => {
    await render(createElement(GlassButton, { id: 'b', backdrop: backdrop(), style }, 'Play'))
    await drawn()
    const b = button()
    const { right, top, height } = b.getBoundingClientRect()
    const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 7 }
    // The pull is a spring that steps by the time between frames, 1/30 s at most: on a slow page the seconds of
    // waiting are not its frames. Its frames run by hand from here, so the test counts them and not the seconds.
    const by = byHand()
    try {
      b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
      b.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: right + 36, pointerType: 'mouse' }))
      // A frame a poll: the glass asks for its first by its own, so nothing is queued to step before the page has run it.
      await expect.poll(() => (by.step(1), Number(b.style.translate.split('px')[0]))).toBeGreaterThan(2)
      // Stretched along the pull: wider than it is tall.
      const [sx = 1, sy = 1] = b.style.scale.split(' ').map(Number)
      expect(sx).toBeGreaterThan(sy)
      b.dispatchEvent(new PointerEvent('pointerup', { ...at, clientX: right + 36, pointerType: 'mouse' }))
      // It swings back and rests within 3 s of frames: the frames it asks for are run, up to 90 a poll.
      await expect.poll(() => (by.step(), b.style.translate)).toBe('')
    } finally {
      by.stop()
    }
  })

  it('stays in its place with pull={false}', async () => {
    await render(createElement(GlassButton, { id: 'b', backdrop: backdrop(), pull: false, style }, 'Play'))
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

  it('hydrates the server markup without a mismatch, then adds the tier', async () => {
    const element = createElement(GlassButton, { id: 'b', icon: createElement('svg'), iconPosition: 'start' }, 'Play')
    host = document.createElement('div')
    host.innerHTML = renderToString(element)
    document.body.append(host)
    const errors: unknown[] = []
    root = hydrateRoot(host, element, {
      onRecoverableError: (error) => {
        errors.push(error)
      },
    })
    await expect.poll(() => button().dataset['glassTier']).toBe('svg')
    expect(errors).toEqual([])
    expect(button().firstElementChild?.tagName).toBe('svg')
  })

  it('passes className, style, onClick, type and a ref to the button', async () => {
    let clicks = 0
    let seen: HTMLButtonElement | null = null
    await render(
      createElement(
        'form',
        {
          onSubmit: (event: Event) => {
            event.preventDefault()
          },
        },
        createElement(
          GlassButton,
          {
            id: 'b',
            className: 'mine',
            style: { width: 200 },
            type: 'submit',
            onClick: () => {
              clicks++
            },
            ref: (node: HTMLButtonElement | null) => {
              seen = node
            },
          },
          'Save',
        ),
      ),
    )
    const b = button()
    expect(b.tagName).toBe('BUTTON')
    expect(b.className).toBe('mine')
    expect(b.style.width).toBe('200px')
    expect(b.type).toBe('submit')
    expect(seen).toBe(b)
    b.click()
    expect(clicks).toBe(1)
  })

  it('puts the icon at the end unless told otherwise', async () => {
    await render(createElement(GlassButton, { id: 'b', icon: createElement('svg') }, 'Next'))
    expect(button().lastElementChild?.tagName).toBe('svg')
    expect(button().textContent).toBe('Next')
  })

  it('has the look of glass.css: a pill, its size, a pointer cursor and no UA border or font', async () => {
    document.body.style.fontFamily = 'Georgia'
    document.body.style.fontFamily = 'Georgia'
    await render(createElement(GlassButton, { id: 'b', size: 'xl' }, 'Play'))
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

  it('draws from a backdrop passed as a ref, and its text follows the tone of the glass', async () => {
    await render(createElement(OverCanvas))
    await drawn()
    const b = button()
    expect(b.dataset['glassTone']).toBe('light')
    const s = getComputedStyle(b)
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('swells under the mouse, by default', async () => {
    await render(createElement(GlassButton, { id: 'b', backdrop: backdrop(), style }, 'Play'))
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(button().style.scale)).toBeGreaterThan(1)
  })

  it('stays still with interactive={false}', async () => {
    await render(createElement(GlassButton, { id: 'b', backdrop: backdrop(), interactive: false, style }, 'Play'))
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
      await render(createElement(GlassButton, { id: 'b', backdrop: backdrop(), style }, 'Play'))
      await drawn()
      const b = button()
      b.focus()
      expect(document.activeElement).toBe(b)
      const by = byHand()
      try {
        b.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
        // A frame a poll, run by hand: a frame steps the glow by the time between frames, 1/30 s at most, so on a slow
        // page the seconds of waiting are not its frames.
        await expect.poll(() => (by.step(1), Number(given['uGlow']?.[3]))).toBeGreaterThan(0)
        await expect.poll(() => (by.step(1), given['uLight']?.[3])).toBeCloseTo(0.3, 2)
        b.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
        await expect.poll(() => (by.step(), given['uGlow']), { timeout: 6000 }).toEqual([0, 0, 0, 0])
        await expect.poll(() => (by.step(), given['uLight']?.[3])).toBe(0)
      } finally {
        by.stop()
      }
    })
  }

  it('never presses while disabled: no swell, no flash, no light', async () => {
    await render(createElement(GlassButton, { id: 'b', backdrop: backdrop(), disabled: true, style }, 'Play'))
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

/** A canvas and a button over it, the button given a ref to the canvas. */
function OverCanvas(): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  return createElement(
    Fragment,
    null,
    createElement('canvas', {
      ref: canvas,
      width: 300,
      height: 200,
      style: { position: 'absolute', left: 0, top: 0, width: 300, height: 200, background: '#fff' },
    }),
    createElement(GlassButton, { id: 'b', backdrop: canvas, style }, 'Play'),
  )
}

describe('useGlass', () => {
  it('makes a link of your own a glass button, with the same look and the same swell', async () => {
    await render(createElement(LinkButton, { backdrop: backdrop() }))
    await drawn()
    const link = button()
    expect(link.tagName).toBe('A')
    expect(getComputedStyle(link).height).toBe('48px')
    link.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(link.style.scale)).toBeGreaterThan(1)
  })
})

/** A link (a router's Link works the same) that is a glass button, through useGlass and the button's attributes. */
function LinkButton({ backdrop: source }: { backdrop: HTMLCanvasElement }): ReactNode {
  const link = useRef<HTMLAnchorElement>(null)
  useGlass(link, { backdrop: source, interactive: true })
  return createElement(
    'a',
    { ref: link, id: 'b', href: '#docs', 'data-glass': '', 'data-glass-button': '', 'data-glass-size': 'lg', style },
    'Read the docs',
  )
}

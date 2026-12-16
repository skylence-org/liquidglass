import { createElement, Fragment, StrictMode, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { Glass } from './glass.tsx'

let root: Root | null = null

/**
 * Waits this many animation frames: for what must not happen, so the wait follows the page's own
 * pace and not a guess in milliseconds. What must happen is polled for instead.
 */
function frames(count = 1): Promise<void> {
  return new Promise<void>((resolve) => {
    const step = (left: number): void => {
      if (left <= 0) resolve()
      else
        requestAnimationFrame(() => {
          step(left - 1)
        })
    }
    step(count)
  })
}

/** Renders into the root and returns once React has committed (and its effects have run), not later. */
function commit(node: ReactNode): void {
  flushSync(() => {
    root?.render(node)
  })
}

/** The displacement scale of the filter in the page. */
function scale(): string | null {
  return document.querySelector('svg[data-glass-filters] feDisplacementMap')?.getAttribute('scale') ?? null
}
let host: HTMLElement | null = null

/** Renders into a fresh container and waits for effects to run. */
async function render(node: ReactNode): Promise<HTMLElement> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  commit(node)
  await frames()
  return host
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

/** Paints a canvas one colour. */
function fill(canvas: HTMLCanvasElement, colour: string): void {
  const ctx = canvas.getContext('2d')
  if (ctx === null) return
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, canvas.width, canvas.height)
}

const filters = (): number => document.querySelectorAll('svg[data-glass-filters] filter').length

describe('Glass', () => {
  it('renders data-glass on the server, and never a tier', () => {
    const html = renderToString(createElement(Glass, { className: 'card' }, 'Hello'))
    expect(html).toContain('data-glass=""')
    expect(html).not.toContain('data-glass-tier')
  })

  it('hydrates the server markup without a mismatch, then adds the tier', async () => {
    const element = createElement(Glass, { id: 'h' }, 'Hello')
    host = document.createElement('div')
    host.innerHTML = renderToString(element)
    document.body.append(host)
    const errors: unknown[] = []
    root = hydrateRoot(host, element, {
      onRecoverableError: (error) => {
        errors.push(error)
      },
    })
    const hydrated = host
    await expect.poll(() => hydrated.querySelector<HTMLElement>('#h')?.dataset['glassTier']).toBe('svg')
    expect(errors).toEqual([])
  })

  it('adds the refraction tier after mounting, and takes it off on unmount', async () => {
    const container = await render(createElement(Glass, { id: 'g' }))
    const element = container.querySelector<HTMLElement>('#g')
    expect(element?.dataset['glassTier']).toBe('svg')
    expect(filters()).toBe(1)
    root?.unmount()
    root = null
    expect(element?.dataset['glassTier']).toBeUndefined()
    expect(filters()).toBe(0)
  })

  it('makes one filter under StrictMode, and none after unmount', async () => {
    await render(createElement(StrictMode, null, createElement(Glass, { id: 'g' })))
    expect(filters()).toBe(1)
    expect(document.querySelector<HTMLElement>('#g')?.dataset['glassTier']).toBe('svg')
    root?.unmount()
    root = null
    expect(filters()).toBe(0)
  })

  it('keeps the tier and its filter when React re-renders style and className', async () => {
    await render(createElement(Glass, { id: 'g', className: 'a', style: { width: 200 } }))
    commit(createElement(Glass, { id: 'g', className: 'b', style: { width: 260, height: 80 } }))
    const element = document.querySelector<HTMLElement>('#g')
    expect(element?.className).toBe('b')
    expect(element?.dataset['glassTier']).toBe('svg')
    expect(element?.style.getPropertyValue('--glass-refraction')).toMatch(/^url\(#liquidglass-\d+\)$/u)
    expect(filters()).toBe(1)
  })

  it('remakes the filter when the refraction changes', async () => {
    await render(createElement(Glass, { id: 'g', refraction: 4 }))
    expect(scale()).toBe('8')
    commit(createElement(Glass, { id: 'g', refraction: 10 }))
    await expect.poll(scale).toBe('20')
    expect(filters()).toBe(1)
  })

  it('passes the element to a ref', async () => {
    let seen: HTMLDivElement | null = null
    await render(
      createElement(Glass, {
        id: 'g',
        ref: (node: HTMLDivElement | null) => {
          seen = node
        },
      }),
    )
    expect(seen).toBe(document.querySelector('#g'))
  })

  it('draws itself from a backdrop passed as a ref, and keeps its canvas when its text changes', async () => {
    const scene = document.createElement('canvas')
    scene.width = 200
    scene.height = 200
    scene.style.cssText = 'position:absolute;left:0;top:0;width:200px;height:200px'
    fill(scene, '#ff0000')
    document.body.append(scene)
    const backdrop = { current: scene }
    const style = { position: 'absolute', left: 20, top: 20, width: 120, height: 40 } as const
    const container = await render(createElement(Glass, { id: 'b', backdrop, style }, 'Save'))
    const glass = container.querySelector<HTMLElement>('#b')
    await expect.poll(() => glass?.dataset['glassTier'], { timeout: 5000 }).toBe('webgl2')
    const canvases = (): number | undefined => glass?.querySelectorAll('canvas[data-glass-canvas]').length
    await expect.poll(canvases).toBe(1)
    commit(createElement(Glass, { id: 'b', backdrop, style }, 'Saved'))
    expect(glass?.textContent).toBe('Saved')
    // React set the text over the whole content, canvas included: the glass puts its canvas back.
    await expect.poll(canvases).toBe(1)
    expect(glass?.dataset['glassTier']).toBe('webgl2')
    scene.remove()
  })

  it('passes interactive on to the glass, which then swells under the mouse', async () => {
    const scene = document.createElement('canvas')
    scene.width = 200
    scene.height = 200
    scene.style.cssText = 'position:absolute;left:0;top:0;width:200px;height:200px'
    fill(scene, '#00ff00')
    document.body.append(scene)
    const style = { position: 'absolute', left: 20, top: 20, width: 120, height: 40 } as const
    const container = await render(createElement(Glass, { id: 'i', backdrop: scene, interactive: true, style }))
    const glass = container.querySelector<HTMLElement>('#i')
    await expect.poll(() => glass?.dataset['glassTier'], { timeout: 5000 }).toBe('webgl2')
    expect(glass?.hasAttribute('interactive')).toBe(false)
    expect(glass?.style.scale).toBe('')
    glass?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(glass?.style.scale)).toBeGreaterThan(1)
    scene.remove()
  })

  it('reads a ref to a sibling backdrop once it is set, with no re-render', async () => {
    const container = await render(createElement(Hero))
    await expect
      .poll(() => container.querySelector<HTMLElement>('#r')?.dataset['glassTier'], { timeout: 5000 })
      .toBe('webgl2')
  })
})

/** The usage the README shows: a canvas and glass over it, the glass given a ref to the canvas. */
function Hero(): ReactNode {
  const scene = useRef<HTMLCanvasElement>(null)
  return createElement(
    Fragment,
    null,
    createElement('canvas', { ref: scene, width: 200, height: 100 }),
    createElement(Glass, { id: 'r', backdrop: scene, style: { width: 120, height: 40 } }),
  )
}

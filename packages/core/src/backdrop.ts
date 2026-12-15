import { parseRadius } from './displacement.ts'
import { contentRect, textureWindow, type Box, type Size } from './mapping.ts'
import { Renderer, type BackdropSource, type RenderResult } from './webgl.ts'

/** The renderer of each document, shared by its glasses and given back when the last one goes. */
const shared = new WeakMap<Document, { renderer: Renderer; users: number; timer: number }>()

/** How long a renderer no glass uses is kept, so glass that comes and goes reuses one context. */
const KEEP_MS = 1000

function acquire(doc: Document, win: Window): Renderer | null {
  const entry = shared.get(doc)
  if (entry !== undefined) {
    win.clearTimeout(entry.timer)
    entry.users++
    return entry.renderer
  }
  const renderer = Renderer.create(doc)
  if (renderer !== null) shared.set(doc, { renderer, users: 1, timer: 0 })
  return renderer
}

function release(doc: Document, win: Window): void {
  const entry = shared.get(doc)
  if (entry === undefined) return
  entry.users--
  if (entry.users > 0) return
  entry.timer = win.setTimeout(() => {
    if (entry.users > 0) return
    entry.renderer.dispose()
    shared.delete(doc)
  }, KEEP_MS)
}

export type BackdropOptions = {
  refraction: number
  bevel: number
  /** Upload and redraw on every frame, for a canvas that changes. */
  live: boolean
  /** Told after each draw whether the glass shows the backdrop now. */
  onDrawn(drawn: boolean): void
}

/**
 * The webgl2 tier on one glass: a canvas inside the glass, drawn from the backdrop behind it and
 * redrawn when the page scrolls or resizes, the glass or the backdrop changes size, or an image
 * loads. Returns what takes it off, or null where there is no WebGL2.
 */
export function attachBackdrop(
  element: HTMLElement,
  source: BackdropSource,
  options: BackdropOptions,
): (() => void) | null {
  const doc = element.ownerDocument
  const win = doc.defaultView
  const renderer = win === null ? null : acquire(doc, win)
  if (win === null || renderer === null) return null
  const canvas = glassCanvas(element)
  let frame = 0
  let refused = false

  const draw = (): void => {
    frame = 0
    if (options.live) renderer.invalidate(source)
    const result = render(renderer, element, source, canvas, options)
    refused = result === 'tainted' || result === 'failed'
    options.onDrawn(result === 'drawn')
    if (options.live && result === 'drawn') schedule()
  }
  const schedule = (): void => {
    if (frame === 0 && !refused) frame = win.requestAnimationFrame(draw)
  }
  /** The backdrop itself changed (loaded, a new src, a new size): upload it again. */
  const changed = (): void => {
    refused = false
    renderer.invalidate(source)
    schedule()
  }
  const stop = [
    listen(win, 'scroll', schedule, { capture: true, passive: true }),
    listen(win, 'resize', schedule, { passive: true }),
    listen(source, 'load', changed),
    observe(element, source, schedule, changed),
    renderer.onContext((lost) => {
      if (lost) options.onDrawn(false)
      else changed()
    }),
  ]
  schedule()
  return () => {
    win.cancelAnimationFrame(frame)
    for (const off of stop) off()
    canvas.remove()
    release(doc, win)
  }
}

function glassCanvas(element: HTMLElement): HTMLCanvasElement {
  const canvas = element.ownerDocument.createElement('canvas')
  canvas.dataset['glassCanvas'] = ''
  canvas.setAttribute('aria-hidden', 'true')
  element.prepend(canvas)
  return canvas
}

function listen(target: EventTarget, type: string, handler: () => void, options?: AddEventListenerOptions): () => void {
  target.addEventListener(type, handler, options)
  return () => {
    target.removeEventListener(type, handler, options)
  }
}

function observe(element: HTMLElement, source: BackdropSource, moved: () => void, changed: () => void): () => void {
  const resize = new ResizeObserver(moved)
  const restyle = new MutationObserver(moved)
  const replaced = new MutationObserver(changed)
  resize.observe(element)
  resize.observe(source)
  restyle.observe(element, { attributes: true, attributeFilter: ['class', 'style'] })
  restyle.observe(source, { attributes: true, attributeFilter: ['class', 'style'] })
  replaced.observe(source, { attributes: true, attributeFilter: ['src', 'srcset', 'width', 'height'] })
  return () => {
    resize.disconnect()
    restyle.disconnect()
    replaced.disconnect()
  }
}

function render(
  renderer: Renderer,
  element: HTMLElement,
  source: BackdropSource,
  canvas: HTMLCanvasElement,
  options: BackdropOptions,
): RenderResult | 'empty' {
  const view = element.ownerDocument.defaultView
  if (view === null) return 'lost'
  const natural = naturalSize(source)
  // An image that has not arrived (or never will) has nothing to show yet.
  if (natural.width <= 0 || natural.height <= 0) return 'empty'
  const box = contentBox(source, view)
  const style = view.getComputedStyle(source)
  const content = contentRect(box, natural, style.objectFit, style.objectPosition)
  const where = textureWindow(element.getBoundingClientRect(), box, content)
  if (where === null) return 'empty'
  const own = view.getComputedStyle(element)
  const width = element.offsetWidth
  const height = element.offsetHeight
  return renderer.draw(canvas, source, {
    window: where.window,
    visible: where.visible,
    look: {
      width,
      height,
      dpr: view.devicePixelRatio,
      radius: parseRadius(own.borderTopLeftRadius, width, height),
      refraction: options.refraction,
      bevel: options.bevel,
      blur: px(own.getPropertyValue('--glass-blur').trim()),
      saturate: (Number(own.getPropertyValue('--glass-saturate').trim().replace(/%$/u, '')) || 100) / 100,
    },
  })
}

/** The backdrop's content box on the page: its border box less borders and padding. */
function contentBox(source: BackdropSource, view: Window): Box {
  const rect = source.getBoundingClientRect()
  const s = view.getComputedStyle(source)
  const left = px(s.borderLeftWidth) + px(s.paddingLeft)
  const top = px(s.borderTopWidth) + px(s.paddingTop)
  const right = px(s.borderRightWidth) + px(s.paddingRight)
  const bottom = px(s.borderBottomWidth) + px(s.paddingBottom)
  return { x: rect.x + left, y: rect.y + top, width: rect.width - left - right, height: rect.height - top - bottom }
}

function px(value: string): number {
  return Number(value.replace(/px$/u, '')) || 0
}

function naturalSize(source: BackdropSource): Size {
  if (source instanceof HTMLImageElement) return { width: source.naturalWidth, height: source.naturalHeight }
  return { width: source.width, height: source.height }
}

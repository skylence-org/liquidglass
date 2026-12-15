import { parseRadius } from './displacement.ts'
import { AROUND_SCALE, aroundSize, reachOf, roomOf, type LookInput, type Rgb } from './look.ts'
import { contentRect, textureWindow, type Box, type Size } from './mapping.ts'
import { Renderer, type BackdropSource, type Region, type RenderResult } from './webgl.ts'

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
  /** How far the very edge reads into the glass, in CSS px; undefined: the kit's own. */
  refraction: number | undefined
  /** How much of the glass's own colour covers what it shows; undefined: the kit's own. */
  tint: number | undefined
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
    if (canvas.parentElement !== element) element.prepend(canvas)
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

/**
 * The canvas the glass is drawn into, first in the glass. A framework that rewrites the glass's
 * children (React setting a text child) takes it out with them: each draw puts it back first.
 */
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
  restyle.observe(element, { attributes: true, attributeFilter: ['class', 'style'], childList: true })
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
  const look: LookInput = {
    width: element.offsetWidth,
    height: element.offsetHeight,
    dpr: view.devicePixelRatio,
    radius: parseRadius(view.getComputedStyle(element).borderTopLeftRadius, element.offsetWidth, element.offsetHeight),
    surface: surfaceOf(element.parentElement, view),
    refraction: options.refraction,
    tint: options.tint,
  }
  const room = roomOf(look.height)
  const rect = element.getBoundingClientRect()
  const canvasBox = {
    x: rect.x - room.x,
    y: rect.y - room.top,
    width: look.width + 2 * room.x,
    height: look.height + room.top + room.bottom,
  }
  const reach = reachOf(look.height)
  const [aw, ah] = aroundSize(look)
  const aroundBox = {
    x: canvasBox.x - reach,
    y: canvasBox.y - reach,
    width: aw / AROUND_SCALE,
    height: ah / AROUND_SCALE,
  }
  const back = region(canvasBox, box, content)
  const around = region(aroundBox, box, content)
  if (back === null || around === null) return 'empty'
  place(canvas, element, room, canvasBox)
  return renderer.draw(canvas, source, { back, around, look })
}

function region(at: Box, box: Box, content: Box): Region | null {
  const where = textureWindow(at, box, content)
  return where === null ? null : { ...where, width: at.width, height: at.height }
}

/** Puts the canvas around the glass: room beside and above it, and below for its shadow. */
function place(canvas: HTMLCanvasElement, element: HTMLElement, room: { x: number; top: number }, at: Box): void {
  const style = `left:${-room.x - element.clientLeft}px;top:${-room.top - element.clientTop}px;width:${at.width}px;height:${at.height}px`
  if (canvas.getAttribute('style') !== style) canvas.setAttribute('style', style)
}

/** The colour the glass sits on: the first ancestor with a painted background, else the page's. */
function surfaceOf(from: Element | null, view: Window): Rgb {
  for (let at = from; at !== null; at = at.parentElement) {
    const colour = resolve(view.getComputedStyle(at).backgroundColor, view.document)
    if (colour !== null) return colour
  }
  return view.getComputedStyle(view.document.documentElement).colorScheme.includes('dark') ? [0, 0, 0] : [1, 1, 1]
}

/** Computed colours already resolved, and the 1 × 1 canvas each document resolves them on. */
const resolved = new Map<string, Rgb | null>()
const probes = new WeakMap<Document, CanvasRenderingContext2D | null>()

/**
 * A computed colour as sRGB 0 to 1, or null where it is not painted (transparent). Any CSS colour
 * (oklch, color(), lab…) is painted into a 1 × 1 canvas and read back, as Liquid Glass UI does.
 */
function resolve(value: string, doc: Document): Rgb | null {
  const known = resolved.get(value)
  if (known !== undefined) return known
  let probe = probes.get(doc)
  if (probe === undefined) {
    const canvas = doc.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    probe = canvas.getContext('2d', { willReadFrequently: true })
    probes.set(doc, probe)
  }
  if (probe === null) return [1, 1, 1]
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = value
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data
  const colour: Rgb | null = a === 0 ? null : [r / 255, g / 255, b / 255]
  if (resolved.size > 400) resolved.clear()
  resolved.set(value, colour)
  return colour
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

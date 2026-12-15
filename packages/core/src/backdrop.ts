import { displacementPixels, parseRadius, type GlassShape } from './displacement.ts'
import { contentRect, textureWindow, type Box, type Size } from './mapping.ts'
import { Renderer, type BackdropSource, type GlassTextures, type RenderResult } from './webgl.ts'

/** The renderer of each document, shared by its glasses and given back when the last one goes. */
const shared = new WeakMap<Document, { renderer: Renderer; users: number }>()

function acquire(doc: Document): Renderer | null {
  const entry = shared.get(doc)
  if (entry !== undefined) {
    entry.users++
    return entry.renderer
  }
  const renderer = Renderer.create(doc)
  if (renderer !== null) shared.set(doc, { renderer, users: 1 })
  return renderer
}

function release(doc: Document): void {
  const entry = shared.get(doc)
  if (entry === undefined) return
  entry.users--
  if (entry.users > 0) return
  entry.renderer.dispose()
  shared.delete(doc)
}

export type BackdropOptions = {
  refraction: number
  bevel: number
  /** Redraw on every frame, for a canvas or video that changes. */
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
  const renderer = win === null ? null : acquire(doc)
  if (win === null || renderer === null) return null
  let textures: GlassTextures | null = renderer.textures()
  const canvas = doc.createElement('canvas')
  canvas.dataset['glassCanvas'] = ''
  canvas.setAttribute('aria-hidden', 'true')
  element.prepend(canvas)
  let frame = 0
  let tainted = false
  const map = { key: '' }

  const draw = (): void => {
    frame = 0
    const result = textures === null ? 'lost' : render(renderer, element, source, canvas, textures, map, options)
    if (result === 'tainted') tainted = true
    options.onDrawn(result === 'drawn')
    if (options.live && result === 'drawn') schedule()
  }
  const schedule = (): void => {
    if (frame === 0 && !tainted) frame = win.requestAnimationFrame(draw)
  }
  const stop = [
    listen(win, 'scroll', schedule, { capture: true, passive: true }),
    listen(win, 'resize', schedule, { passive: true }),
    listen(source, 'load', schedule),
    observe(element, source, schedule),
    renderer.onContext((lost) => {
      textures = lost ? null : renderer.textures()
      map.key = ''
      if (lost) options.onDrawn(false)
      else schedule()
    }),
  ]
  schedule()
  return () => {
    win.cancelAnimationFrame(frame)
    for (const off of stop) off()
    canvas.remove()
    if (textures !== null && !renderer.lost) renderer.free(textures)
    release(doc)
  }
}

function listen(target: EventTarget, type: string, handler: () => void, options?: AddEventListenerOptions): () => void {
  target.addEventListener(type, handler, options)
  return () => {
    target.removeEventListener(type, handler, options)
  }
}

function observe(element: HTMLElement, source: BackdropSource, handler: () => void): () => void {
  const resize = new ResizeObserver(handler)
  const restyle = new MutationObserver(handler)
  resize.observe(element)
  resize.observe(source)
  restyle.observe(element, { attributes: true, attributeFilter: ['class', 'style'] })
  restyle.observe(source, { attributes: true, attributeFilter: ['class', 'style', 'src', 'width', 'height'] })
  return () => {
    resize.disconnect()
    restyle.disconnect()
  }
}

function render(
  renderer: Renderer,
  element: HTMLElement,
  source: BackdropSource,
  canvas: HTMLCanvasElement,
  textures: GlassTextures,
  map: { key: string },
  options: BackdropOptions,
): RenderResult | 'empty' {
  const view = element.ownerDocument.defaultView
  if (view === null) return 'lost'
  const box = contentBox(source, view)
  const style = view.getComputedStyle(source)
  const content = contentRect(box, naturalSize(source), style.objectFit, style.objectPosition)
  const where = textureWindow(element.getBoundingClientRect(), box, content)
  if (where === null) return 'empty'
  const shape: GlassShape = {
    width: element.offsetWidth,
    height: element.offsetHeight,
    radius: parseRadius(view.getComputedStyle(element).borderTopLeftRadius, element.offsetWidth, element.offsetHeight),
  }
  const key = [shape.width, shape.height, shape.radius, options.bevel].join(' ')
  if (key !== map.key) {
    renderer.uploadMap(
      textures,
      displacementPixels(shape, options.bevel),
      Math.max(1, Math.round(shape.width)),
      Math.max(1, Math.round(shape.height)),
    )
    map.key = key
  }
  const uploaded = renderer.upload(textures, source)
  if (uploaded !== 'drawn') return uploaded
  const own = view.getComputedStyle(element)
  return renderer.draw(canvas, textures, {
    window: where.window,
    visible: where.visible,
    glass: { width: shape.width, height: shape.height },
    dpr: view.devicePixelRatio,
    refraction: options.refraction,
    blur: Number(own.getPropertyValue('--glass-blur').trim().replace(/px$/u, '')) || 0,
    saturate: (Number(own.getPropertyValue('--glass-saturate').trim().replace(/%$/u, '')) || 100) / 100,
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
  if (source instanceof HTMLVideoElement) return { width: source.videoWidth, height: source.videoHeight }
  return { width: source.width, height: source.height }
}

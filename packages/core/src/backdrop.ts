import { loopOf, type FrameLoop, type Ticker } from './frames.ts'
import { interact, pressOn, type Pressable } from './interaction.ts'
import { AROUND_SCALE, aroundSize, reachOf, roomFor, toneOf, type LookInput, type Pose, type Room } from './look.ts'
import { textureWindow, type Box, type Size } from './mapping.ts'
import { Motion } from './motion.ts'
import { framePose, scaleOf } from './pose.ts'
import { observe, StyleCache, watchTheme } from './styles.ts'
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
  /** Swell under a hover and a press, and light up under a press (motion.ts). */
  interactive: boolean
  /** Told whether the glass shows the backdrop, whenever that changes. */
  onDrawn(drawn: boolean): void
}

type Frame = { result: RenderResult | 'empty' | 'same'; relit: boolean }

/**
 * The webgl2 tier on one glass: a canvas inside the glass, drawn from the backdrop behind it and
 * redrawn when the page scrolls or resizes, the glass or the backdrop changes size, or an image
 * loads. Interactive glass also swells under a hover and a press and lights up under a press, on
 * the window's frame loop, and stops asking for frames once it rests. Returns what takes it off,
 * or null where there is no WebGL2.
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
  const glass = new BackdropGlass(element, source, options, renderer, win)
  return () => {
    glass.detach()
    release(doc, win)
  }
}

class BackdropGlass {
  readonly #element: HTMLElement
  readonly #source: BackdropSource
  readonly #options: BackdropOptions
  readonly #renderer: Renderer
  readonly #win: Window
  readonly #canvas: HTMLCanvasElement
  readonly #loop: FrameLoop
  readonly #styles: StyleCache
  readonly #pressable: Pressable | null
  readonly #watched: { stop: () => void; quiet: () => void }
  readonly #offs: (() => void)[]
  /** Something behind or around the glass changed: the next frame is drawn even if it reads the same. */
  #stale = true
  #refused = false
  #shown: boolean | null = null
  /** What the canvas shows: the frame last drawn, as its job. */
  #last = ''
  /** The CSS scale last written on the glass. */
  #scaled = ''

  constructor(element: HTMLElement, source: BackdropSource, options: BackdropOptions, renderer: Renderer, win: Window) {
    this.#element = element
    this.#source = source
    this.#options = options
    this.#renderer = renderer
    this.#win = win
    this.#canvas = glassCanvas(element)
    this.#loop = loopOf(win)
    this.#styles = new StyleCache(element, source, win)
    this.#pressable = options.interactive ? { element, motion: new Motion(), wake: this.#wake } : null
    this.#watched = observe(element, source, this.#styles, this.#schedule, this.#changed)
    this.#offs = [
      listen(win, 'scroll', this.#schedule, { capture: true, passive: true }),
      listen(win, 'resize', this.#resized, { passive: true }),
      listen(source, 'load', this.#changed),
      this.#watched.stop,
      watchTheme(element.ownerDocument, win, () => {
        this.#styles.pageChanged()
        this.#schedule()
      }),
      renderer.onContext((lost) => {
        if (lost) this.#show(false)
        else this.#changed()
      }),
    ]
    if (this.#pressable !== null) {
      this.#offs.push(interact(this.#pressable, this.#loop))
      this.#loop.lean(this.#tick)
    }
    this.#schedule()
  }

  detach(): void {
    this.#loop.remove(this.#tick)
    for (const off of this.#offs) off()
    this.#scale('')
    delete this.#element.dataset['glassTone']
    this.#canvas.remove()
  }

  readonly #wake = (): void => {
    if (!this.#refused) this.#loop.request(this.#tick)
  }

  readonly #schedule = (): void => {
    this.#stale = true
    this.#wake()
  }

  /** The window changed size: styles that depend on it (a breakpoint) are read again. */
  readonly #resized = (): void => {
    this.#styles.glassChanged()
    this.#styles.sourceChanged()
    this.#schedule()
  }

  /** The backdrop itself changed (loaded, a new src, a new size): upload it again. */
  readonly #changed = (): void => {
    this.#refused = false
    this.#renderer.invalidate(this.#source)
    this.#schedule()
  }

  /** A frame: the glass steps (interactive glass), is scaled, and is drawn. True asks for the next frame. */
  readonly #tick: Ticker = (dt) => {
    if (this.#canvas.parentElement !== this.#element) this.#element.prepend(this.#canvas)
    if (this.#renderer.lost || this.#refused) {
      this.#scale('')
      return false
    }
    const motion = this.#pressable?.motion
    const moving = motion?.step(dt, this.#element.offsetWidth, this.#loop.still) === true
    if (motion !== undefined) this.#scale(scaleOf(motion))
    if (this.#options.live) {
      this.#renderer.invalidate(this.#source)
      this.#stale = true
    }
    const { result, relit } = this.#frame()
    if (result !== 'same') this.#show(result === 'drawn')
    this.#refused = result === 'tainted' || result === 'failed'
    // Glass that is not drawn (no backdrop yet, or one it cannot show) does not swell either.
    if (result !== 'drawn' && result !== 'same') {
      this.#scale('')
      return false
    }
    return moving || relit || (this.#options.live && result === 'drawn')
  }

  #show(drawn: boolean): void {
    if (!drawn) delete this.#element.dataset['glassTone']
    if (drawn === this.#shown) return
    this.#shown = drawn
    this.#options.onDrawn(drawn)
  }

  /** Scales the glass for a hover or a press ('' at rest), and does not hear that as a change of its style. */
  #scale(value: string): void {
    if (value === this.#scaled) return
    this.#scaled = value
    this.#element.style.scale = value
    this.#watched.quiet()
  }

  /** Measures the glass, works out its frame and draws it, unless it is the frame already shown. */
  #frame(): Frame {
    const natural = naturalSize(this.#source)
    // An image that has not arrived (or never will) has nothing to show yet.
    if (natural.width <= 0 || natural.height <= 0) return { result: 'empty', relit: false }
    const element = this.#element
    const { look, left, top, relit } = this.#look()
    const room = roomFor(look)
    const at = {
      x: left - room.x,
      y: top - room.top,
      width: look.width + 2 * room.x,
      height: look.height + room.top + room.bottom,
    }
    const reach = reachOf(look.height)
    const [aw, ah] = aroundSize(look)
    const near = { x: at.x - reach, y: at.y - reach, width: aw / AROUND_SCALE, height: ah / AROUND_SCALE }
    const { box, content } = this.#styles.content(natural)
    const back = region(at, box, content)
    const around = region(near, box, content)
    if (back === null || around === null) return { result: 'empty', relit }
    place(this.#canvas, element, room, at)
    const job = { back, around, look }
    const key = JSON.stringify(job)
    if (!this.#stale && key === this.#last) return { result: 'same', relit }
    this.#stale = false
    const result = this.#renderer.draw(this.#canvas, this.#source, job)
    this.#last = result === 'drawn' ? key : ''
    return { result, relit }
  }

  /**
   * The glass on this frame: its look, and where its layout box is on screen. A press scales
   * interactive glass: its box on screen is scaled, its layout size is not. Its canvas is laid out
   * unscaled about the same centre and scales with it, as Liquid Glass UI's does. Glass that stays
   * still is placed from its box's top left corner, as it always was.
   */
  #look(): { look: LookInput; left: number; top: number; relit: boolean } {
    const element = this.#element
    const width = element.offsetWidth
    const height = element.offsetHeight
    const surface = this.#styles.surface()
    const tone = toneOf(surface)
    if (element.dataset['glassTone'] !== tone) element.dataset['glassTone'] = tone
    const rect = element.getBoundingClientRect()
    const scaled = this.#pressable !== null
    const left = scaled ? rect.x + (rect.width - width) / 2 : rect.x
    const top = scaled ? rect.y + (rect.height - height) / 2 : rect.y
    let pose: Pose | undefined
    let relit = false
    if (this.#pressable !== null) {
      const centre = { x: left + width / 2, y: top + height / 2 }
      const { cursor } = this.#loop
      const toCursor = { dx: cursor.x - centre.x, dy: cursor.y - centre.y, mix: cursor.mix }
      const press = pressOn(this.#pressable, centre)
      ;({ pose, relit } = framePose(this.#pressable.motion, { width, height, surface }, toCursor, press))
    }
    const { refraction, tint } = this.#options
    const radius = this.#styles.radius(width, height)
    const look = { width, height, dpr: this.#win.devicePixelRatio, radius, surface, refraction, tint, pose }
    return { look, left, top, relit }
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

function region(at: Box, box: Box, content: Box): Region | null {
  const where = textureWindow(at, box, content)
  return where === null ? null : { ...where, width: at.width, height: at.height }
}

/** Puts the canvas around the glass: room beside and above it, and below for its shadow. */
function place(canvas: HTMLCanvasElement, element: HTMLElement, room: Room, at: Box): void {
  const style = `left:${-room.x - element.clientLeft}px;top:${-room.top - element.clientTop}px;width:${at.width}px;height:${at.height}px`
  if (canvas.getAttribute('style') !== style) canvas.setAttribute('style', style)
}

function naturalSize(source: BackdropSource): Size {
  if (source instanceof HTMLImageElement) return { width: source.naturalWidth, height: source.naturalHeight }
  return { width: source.width, height: source.height }
}

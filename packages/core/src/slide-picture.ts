/*!
 * Ported from Liquid Glass UI's GlassSlideToConfirm and engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What lies beneath a slide's thumb: its track, its label and its fill, painted by the page picture's
 * painter of elements (dom-snapshot.ts, the one the page effects use) into a canvas the glass shader
 * reads. The painter is a chunk of its own, loaded when the first thumb asks, so that a page without
 * a slide to confirm does not carry it: until it has loaded the thumb is the css tier's.
 */

import { reachOfLens } from './lens-look.ts'
import { AROUND_SCALE } from './look.ts'
import { faceOf } from './slide-look.ts'
import type { GlassFrame, Making, Room } from './slide-lookof.ts'

type Snapshot = typeof import('./page-picture/dom-snapshot.ts')
type Paint = Snapshot['drawDom']
type Around = Snapshot['drawAround']

/** How far around the thumb the light of its resting face reads, in CSS px. */
const FACE_REACH = 84

let loading: Promise<{ paint: Paint; around: Around }> | undefined

/** The painter, and the one of the page around a box (what the rim mirrors), loaded once. */
export function loadPainter(): Promise<{ paint: Paint; around: Around }> {
  loading ??= import('./page-picture/dom-snapshot.ts').then(
    (module) => ({ paint: module.drawDom, around: module.drawAround }),
    (error: unknown) => {
      // (Asked for again by the next slide: a chunk that failed to load may load later.)
      loading = undefined
      throw error
    },
  )
  return loading
}

/** What the picture of the page around a slide needs of its slide: which elements it leaves out, and what to do when it is out of date or has been painted. */
export type AroundHooks = { leave: Element[]; wake: () => void; painted: () => void }

/**
 * The page around a slide's track, painted into a canvas of its own for the thumb's rim to mirror
 * (`mirror`): the track's canvas and `reach` px past it, at AROUND_SCALE. It is taken for the thumb at rest,
 * again as a hold begins, and when the canvas changes size or the colours are read again. Only clear glass
 * mirrors, so nothing is painted for a white thumb.
 */
export class AroundPicture {
  readonly canvas: HTMLCanvasElement
  readonly #hooks: AroundHooks
  #taken: Making['around']
  #key = ''
  #stale = false
  #held = false

  constructor(doc: Document, hooks: AroundHooks) {
    this.canvas = doc.createElement('canvas')
    this.#hooks = hooks
  }

  /** What it shows may have changed: it is painted again at the next frame that needs it. */
  refresh(): void {
    this.#stale = true
  }

  /** The slide does not mirror (any more): the picture goes. True where there was one. */
  clear(): boolean {
    if (this.#key === '') return false
    this.#taken = undefined
    this.#key = ''
    this.#held = false
    this.canvas.width = this.canvas.height = 0
    return true
  }

  /**
   * What the rim mirrors on this frame: the picture of the page around the canvas (`box`, with its `room`), painted if it
   * is due. `dark`: the page is. (On a light one the face the thumb rests in has a light of its own, which looks further out.)
   */
  take(
    paint: Around,
    g: GlassFrame,
    dark: boolean,
    box: DOMRect,
    room: Room,
    width: number,
    height: number,
  ): Making['around'] {
    const clear = Math.max(g.slide.press.x, 1 - g.slide.white.x) > 0.05
    const lit = !dark && faceOf(g.slide.press.x, g.slide.white.x, dark) !== undefined
    const reach = Math.max(reachOfLens(g.geo.d), lit ? FACE_REACH : 0)
    const held = g.slide.press.x > 0.05
    const begun = held && !this.#held
    this.#held = held
    const key = `${width}x${height}+${reach}`
    if (!clear || !(begun || key !== this.#key || this.#stale)) return this.#taken
    const at = { left: box.left - room.x, top: box.top - room.top, width, height }
    const ctx = this.canvas.getContext('2d')
    this.#key = key
    this.#stale = false
    if (ctx === null) return this.#taken
    const w = Math.max(2, Math.ceil((width + 2 * reach) * AROUND_SCALE))
    const h = Math.max(2, Math.ceil((height + 2 * reach) * AROUND_SCALE))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    // (The painter draws from the box's corner: the reach lies to its left and above.)
    ctx.setTransform(AROUND_SCALE, 0, 0, AROUND_SCALE, reach * AROUND_SCALE, reach * AROUND_SCALE)
    const skip = (el: Element): boolean =>
      this.#hooks.leave.includes(el) || (el instanceof HTMLElement && el.dataset['glassSkip'] !== undefined)
    const onStale = (): void => {
      this.#stale = true
      this.#hooks.wake()
    }
    paint(ctx, this.canvas.ownerDocument.body, at, reach, { skip, onStale })
    this.#taken = { reach, width: w / AROUND_SCALE, height: h / AROUND_SCALE, scale: AROUND_SCALE }
    this.#hooks.painted()
    return this.#taken
  }
}

/** Paints the track beneath a thumb (`leave`: the thumb and its canvas) into `picture`, the size of its canvas (CSS px) at `dpr`, `left` and `top` in from its corner. */
export function paintTrack(
  paint: Paint,
  picture: HTMLCanvasElement,
  root: HTMLElement,
  size: { width: number; height: number; dpr: number; left: number; top: number },
  hooks: { leave: Element[]; stale: () => void },
): boolean {
  const device = {
    ...size,
    width: Math.max(1, Math.round(size.width * size.dpr)),
    height: Math.max(1, Math.round(size.height * size.dpr)),
  }
  const skip = (el: Element): boolean =>
    hooks.leave.includes(el) || (el instanceof HTMLElement && el.dataset['glassSlide'] === 'band')
  return paintPicture(paint, picture, device, root, { skip, stale: hooks.stale })
}

export type PictureOptions = {
  /** Elements left out of the picture, with what they hold. */
  skip: (element: Element) => boolean
  /** An image or an SVG that was not ready has loaded: paint again. */
  stale: () => void
}

/** Paints `root` into `canvas` (device px, `dpr` per CSS px), `left` and `top` CSS px in from its corner. */
export function paintPicture(
  paint: Paint,
  canvas: HTMLCanvasElement,
  size: { width: number; height: number; dpr: number; left: number; top: number },
  root: HTMLElement,
  options: PictureOptions,
): boolean {
  const ctx = canvas.getContext('2d')
  if (ctx === null) return false
  if (canvas.width !== size.width || canvas.height !== size.height) {
    canvas.width = size.width
    canvas.height = size.height
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, size.width, size.height)
  ctx.setTransform(size.dpr, 0, 0, size.dpr, size.left * size.dpr, size.top * size.dpr)
  paint(ctx, root, { origin: root.getBoundingClientRect(), skip: options.skip, onStale: options.stale })
  return true
}

/*!
 * Ported from Liquid Glass UI's glass-gather.ts (github.com/bilalgursen/liquid-glass, ce60ac1), itself
 * ported from GlimmScope, the page effect of glimm (glimm.dev, Noman Ijaz). MIT License, Copyright (c)
 * 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * One lean of the page (lean.ts): its field's canvas over the page, its frames on the glass's frame
 * loop, each drawn by the lean's pass (lean-pass.ts) on the one renderer and copied into the canvas.
 * Only the part of the field that shows is drawn (theirs: the scissor).
 */

import type { Core } from './hook.ts'
import type { Renderer } from '../webgl.ts'
import { clamp, GATHER, partWithin, shownWithin, type Drive, type Field, type Frame } from './lean-math.ts'
import type { LeanPass, Uniforms } from './lean-pass.ts'
import { FieldPicture } from './lean-picture.ts'

export type GatherOptions = {
  /** The length the field is measured by, in CSS px (default 420): the page leans most 0.45 × this from the point, and is left alone past 1.15 × this. */
  span?: number
  /** Elements left out of the picture of the page, with everything inside them (what is arriving, and what it arrives in). */
  skip?: (element: Element) => boolean
  /** An element left as it is, live, with the page leaning in around it (what was pressed). It is followed where it goes and as it changes size. */
  keep?: Element
  /** How far in from `keep`'s edge the picture fades out, in CSS px (default 0: it ends at the edge). */
  soft?: number
  /** A line of the viewport the field does not reach above (CSS px from its top). */
  above?: number
  /** The blur of the ring around the point, in CSS px (default `GATHER.haze`). */
  haze?: number
}

/** The attribute on the field's canvas. */
export const FIELD = 'data-page-lean'

/** What the glass leaves out of its own pictures of the page. */
const SKIPPED = 'data-glass-skip'

/**
 * What one lean is given: `fixed`, whether the picture is not to be taken again; `begin`, asked when
 * its field is about to go on the page (it takes the field of the lean before away, and says how far
 * in that lean had the page, as of now); `ended`, told once it ends.
 */
export type Setup = {
  core: Core
  win: Window
  renderer: Renderer
  pass: LeanPass
  field: Field
  point: { x: number; y: number }
  options: GatherOptions
  drive: Drive
  fixed: () => boolean
  begin: () => number
  ended: () => void
}

export class Run {
  readonly canvas: HTMLCanvasElement
  readonly ready: Promise<boolean>
  /** How far in the page is now (a lean that takes over starts from here). */
  gather = 0
  /** How far in the lean before had the page when this one's field went on. */
  #from = 0
  readonly #s: Setup
  readonly #doc: Document
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #picture: FieldPicture
  readonly #dpr: number
  /** Under reduced motion: nothing moves. */
  readonly #still: boolean
  readonly #offs: (() => void)[] = []
  /** The surface's size before the lean grew it: given back at the end. */
  #surface: [number, number] | null = null
  #began = 0
  #blank = true
  #ended = false
  #keep: number[] = [0, 0, 0, 0, 0, 0]
  #keptAt = ''

  constructor(setup: Setup) {
    this.#s = setup
    const { core, win, field, renderer, options } = setup
    this.#doc = win.document
    this.#dpr = Math.min(2, win.devicePixelRatio || 1)
    this.#still = core.loopOf(win).still
    const canvas = this.#doc.createElement('canvas')
    canvas.setAttribute(FIELD, '')
    canvas.setAttribute(SKIPPED, '')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.width = Math.round((field.right - field.left) * this.#dpr)
    canvas.height = Math.round((field.bottom - field.top) * this.#dpr)
    canvas.style.cssText = `position:fixed;z-index:2147482999;pointer-events:none;margin:0;left:${field.left}px;top:${field.top}px;width:${field.right - field.left}px;height:${field.bottom - field.top}px`
    this.canvas = canvas
    this.#ctx = canvas.getContext('2d')
    // Every field of a lean, this one and the one it takes over from, and what the page leaves out of pictures of itself.
    const skip = (element: Element): boolean =>
      element.hasAttribute(FIELD) || element.hasAttribute(SKIPPED) || options.skip?.(element) === true
    this.#picture = new FieldPicture(core, this.#doc, renderer, setup.pass, field, skip, this.end)
    this.#offs.push(
      listen(win, 'scroll', this.#scrolled, { capture: true, passive: true }),
      listen(win, 'resize', this.end),
      renderer.onContext((lost) => {
        if (lost) this.end()
      }),
    )
    this.ready = this.#picture.take(win.performance.now()).then((taken) => taken && this.#begin())
  }

  readonly end = (): void => {
    if (this.#ended) return
    this.#ended = true
    const { core, win, renderer } = this.#s
    core.loopOf(win).remove(this.#tick)
    for (const off of this.#offs) off()
    this.canvas.remove()
    this.#picture.dispose()
    const was = this.#surface
    if (was !== null)
      core.borrow(this.#doc, renderer, (_gl, surface) => {
        if (surface.width > was[0]) surface.width = was[0]
        if (surface.height > was[1]) surface.height = was[1]
      })
    this.#s.ended()
  }

  #begin(): boolean {
    if (this.#ended) return false
    // The lean that had the page is taken away as this one goes on, and this one is drawn at once: no frame of the page between.
    this.#from = this.#s.begin()
    this.gather = this.#from
    const { core, win } = this.#s
    this.#doc.body.append(this.canvas)
    this.#began = win.performance.now()
    this.#follow()
    if (this.#tick()) core.loopOf(win).request(this.#tick)
    return true
  }

  readonly #scrolled = (): void => {
    if (!this.#s.fixed()) this.end()
  }

  readonly #tick = (): boolean => {
    if (this.#ended) return false
    const { win, fixed, drive, field } = this.#s
    const now = win.performance.now()
    if (!fixed()) {
      this.#picture.refresh(now)
      this.#follow()
    }
    const frame = drive(now - this.#began, this.#from, field.reach)
    if (frame === null) {
      this.end()
      return false
    }
    this.gather = frame.gather
    this.#draw(frame)
    return true
  }

  /** What is left as it is, followed while the picture is taken: its box, corner and soft edge, from the field. */
  #follow(): void {
    const { keep, soft = 0 } = this.#s.options
    if (keep?.isConnected !== true) return
    const { field, win } = this.#s
    const kept = keep.getBoundingClientRect()
    const where = `${kept.left},${kept.top},${kept.width},${kept.height}`
    if (where === this.#keptAt) return
    this.#keptAt = where
    const radius = this.#s.core.parseRadius(win.getComputedStyle(keep).borderTopLeftRadius, kept.width, kept.height)
    // Its room is as much smaller as it is drawn smaller (a slide that goes in with the page).
    const drawn = keep instanceof HTMLElement && keep.offsetWidth > 0 ? kept.width / keep.offsetWidth : 1
    this.#keep = [
      kept.left + kept.width / 2 - field.left,
      kept.top + kept.height / 2 - field.top,
      kept.width / 2,
      kept.height / 2,
      Math.min(kept.width / 2, kept.height / 2, radius),
      Math.max(0, soft) * drawn,
    ]
  }

  #draw(frame: Frame): void {
    const { core, field, pass, renderer, point, options } = this.#s
    const ctx = this.#ctx
    const { texture } = this.#picture
    const { canvas } = this
    const scale = clamp(field.span / 600, 0.25, 1)
    const ring = this.#still ? 0 : frame.ring
    const pull = this.#still ? 0 : GATHER.pull
    const hazePx = (options.haze ?? GATHER.haze) * scale
    const o = { x: point.x - field.left, y: point.y - field.top }
    // How far out of the point this frame can show anything: all of the field while a ripple runs.
    const far =
      ring > 0
        ? field.reach
        : shownWithin(
            Math.abs(frame.gather) * pull,
            Math.abs(frame.haze) * hazePx,
            GATHER.falloff * field.span,
            field.reach,
          )
    const part = partWithin(o, far, this.#dpr, canvas.width, canvas.height)
    const w = part.x1 - part.x0
    const h = part.y1 - part.y0
    if (ctx === null || texture === null || far <= 0 || w <= 0 || h <= 0) {
      // Nothing of it shows: the canvas is cleared once, and left alone until something does.
      if (!this.#blank) ctx?.clearRect(0, 0, canvas.width, canvas.height)
      this.#blank = true
      return
    }
    this.#blank = false
    const uniforms = this.#uniforms(frame, ring, o, scale)
    core.borrow(this.#doc, renderer, (_gl, surface) => {
      this.#surface ??= [surface.width, surface.height]
      pass.draw(surface, texture, uniforms, part, canvas.width, canvas.height)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(surface, 0, surface.height - h, w, h, part.x0, part.y0, w, h)
    })
  }

  #uniforms(frame: Frame, ring: number, o: { x: number; y: number }, scale: number): Uniforms {
    const { field, options } = this.#s
    const { picture } = this.#picture
    const still = this.#still
    const [kx = 0, ky = 0, kw = 0, kh = 0, kr = 0, ks = 0] = this.#keep
    const at = picture?.scale ?? 1
    return {
      uAt: [field.left, field.top],
      uView: picture === null ? [1, 1] : [picture.source.width / at, picture.source.height / at],
      uRes: [field.right - field.left, field.bottom - field.top],
      uDpr: [at],
      uO: [o.x, o.y],
      uSpan: [field.span],
      uReach: [field.reach],
      uScale: [scale],
      uGather: [frame.gather],
      uHaze: [frame.haze],
      uFront: [frame.front],
      uWidth: [(0.5 * field.reach) / Math.sqrt(GATHER.tight)],
      uRing: [ring],
      uLean: [still ? 0 : GATHER.pull, GATHER.falloff],
      uWave: [options.haze ?? GATHER.haze, still ? 0 : GATHER.crest, still ? 0 : GATHER.trough, GATHER.wake],
      uSplit: [still ? 0 : GATHER.split],
      uKeep: [kx, ky, kw, kh],
      uKeepR: [kr],
      uKeepSoft: [ks],
    }
  }
}

function listen(target: EventTarget, type: string, handler: () => void, options?: AddEventListenerOptions): () => void {
  target.addEventListener(type, handler, options)
  return () => {
    target.removeEventListener(type, handler, options)
  }
}

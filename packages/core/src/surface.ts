/**
 * Where the renderer (webgl.ts) draws a glass before the glass's own canvas shows it, and how it
 * goes there.
 */

import type { LookInput } from './look.ts'
import type { RenderResult } from './webgl.ts'

/**
 * The canvas the renderer draws every glass into, one after another, each in its lower left corner
 * (the viewport's origin), and copies to the glass's own canvas with drawImage. It only ever grows,
 * a step at a time: a canvas given a new size is given a new drawing buffer, which costs far more
 * than the copy (about 0.8 ms a time in Chromium, against some 0.02 ms for a copy), so glass of
 * many sizes drawn on one frame must not each resize it. An OffscreenCanvas where one draws WebGL2,
 * else a canvas that is never shown.
 */
export type Surface = OffscreenCanvas | HTMLCanvasElement

const OPTIONS: WebGLContextAttributes = { premultipliedAlpha: true, antialias: false, depth: false }

/**
 * The surface and context each document's renderer was made with (one renderer a document at a
 * time, canvas.ts): what a page effect draws with (borrow.ts).
 */
export const surfaces: WeakMap<Document, { surface: Surface; gl: WebGL2RenderingContext }> = new WeakMap()

/** A surface with a WebGL2 context; null where there is none. */
export function surfaceOf(doc: Document): { surface: Surface; gl: WebGL2RenderingContext } | null {
  const win = doc.defaultView
  let found: { surface: Surface; gl: WebGL2RenderingContext } | null = null
  if (win !== null && 'OffscreenCanvas' in win) {
    const offscreen = new win.OffscreenCanvas(1, 1)
    const gl = offscreen.getContext('webgl2', OPTIONS)
    if (gl !== null) found = { surface: offscreen, gl }
  }
  if (found === null) {
    const canvas = doc.createElement('canvas')
    const gl = canvas.getContext('webgl2', OPTIONS)
    if (gl !== null) found = { surface: canvas, gl }
  }
  if (found !== null) surfaces.set(doc, found)
  return found
}

/** How much the surface grows by at least, in device pixels: glass that swells does not grow it on every frame. */
const STEP = 64

/** Makes room on the surface for a glass this size (device pixels). `tight`: and takes away what it does not need. */
export function fit(surface: Surface, width: number, height: number, tight = false): void {
  const roomy = tight && isRoomy(surface, width, height)
  if (surface.width < width || roomy) surface.width = Math.ceil(width / STEP) * STEP
  if (surface.height < height || roomy) surface.height = Math.ceil(height / STEP) * STEP
}

/** Whether the surface is larger than a glass this size needs. */
export const isRoomy = (surface: Surface, width: number, height: number): boolean =>
  surface.width >= width + STEP || surface.height >= height + STEP

/** A glass waiting to be drawn at the end of a frame (Queue): its canvas, look and pictures. */
type Pass = {
  target: HTMLCanvasElement | null
  look: LookInput | null
  back: WebGLTexture | null
  around: WebGLTexture | null
  front: WebGLTexture | null
}

/** Draws one glass waiting in a Queue. */
type Draw = (
  target: HTMLCanvasElement,
  look: LookInput,
  back: WebGLTexture | null,
  around: WebGLTexture | null,
  front: WebGLTexture | null,
) => void

/**
 * The glass of a frame (frames.ts), from `begin` until `end`: each glass's pictures are drawn as it
 * comes, and the glass itself waits to be drawn with the others, after every picture. A queued
 * glass's draw reports 'drawn' before it is: `end` draws it unless it is dropped first
 * (Renderer.forget), and drops what the hand-off says. Neither of the hand-off's failures can
 * happen in between: a context lost is heard by every glass (Renderer.onContext) and not drawn
 * into, and a glass's canvas is only ever given a 2D context (handOff).
 */
export class Queue {
  readonly #passes: Pass[] = []
  /** How many of the passes wait; -1 outside a frame. */
  #count = -1

  get open(): boolean {
    return this.#count >= 0
  }

  begin(): void {
    this.#count = 0
  }

  add(
    target: HTMLCanvasElement,
    look: LookInput,
    back: WebGLTexture | null,
    around: WebGLTexture | null,
    front: WebGLTexture | null,
  ): void {
    let pass = this.#passes[this.#count]
    if (pass === undefined) this.#passes.push((pass = { target, look, back, around, front }))
    pass.target = target
    pass.look = look
    pass.back = back
    pass.around = around
    pass.front = front
    this.#count++
  }

  /** The glass drawn into `target` is gone: it is not drawn at the end of the frame. */
  drop(target: HTMLCanvasElement): void {
    for (const pass of this.#passes) if (pass.target === target) pass.target = null
  }

  /** The frame ends: each glass waiting is drawn, in the order it came. */
  end(draw: Draw): void {
    const count = Math.max(0, this.#count)
    this.#count = -1
    for (let i = 0; i < count; i++) {
      const pass = this.#passes[i]
      if (pass === undefined || pass.target === null || pass.look === null) continue
      draw(pass.target, pass.look, pass.back, pass.around, pass.front)
      pass.target = null
      pass.look = null
    }
  }
}

/** The canvas of glass drawn in part (lens-part.ts), in device px: its size, and where on it, from its top left, the part goes. */
export type Place = { width: number; height: number; x: number; y: number }

/** Copies the glass just drawn on the surface to its own canvas: all of it, or (`place`) a part, the rest of it empty. */
export function handOff(
  surface: Surface,
  target: HTMLCanvasElement,
  width: number,
  height: number,
  place?: Place,
): RenderResult {
  const w = place?.width ?? width
  const h = place?.height ?? height
  if (target.width !== w) target.width = w
  if (target.height !== h) target.height = h
  const ctx = target.getContext('2d')
  if (ctx === null) return 'lost'
  // The glass takes the place of what the canvas showed, also where a part is not: nothing to clear first. (A canvas
  // given a new size forgets its composite operation.)
  if (ctx.globalCompositeOperation !== 'copy') ctx.globalCompositeOperation = 'copy'
  // The glass is in the lower left corner of the surface.
  ctx.drawImage(surface, 0, surface.height - height, width, height, place?.x ?? 0, place?.y ?? 0, width, height)
  return 'drawn'
}

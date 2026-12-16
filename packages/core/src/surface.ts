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

/** A surface with a WebGL2 context; null where there is none. */
export function surfaceOf(doc: Document): { surface: Surface; gl: WebGL2RenderingContext } | null {
  const win = doc.defaultView
  if (win !== null && 'OffscreenCanvas' in win) {
    const offscreen = new win.OffscreenCanvas(1, 1)
    const gl = offscreen.getContext('webgl2', OPTIONS)
    if (gl !== null) return { surface: offscreen, gl }
  }
  const canvas = doc.createElement('canvas')
  const gl = canvas.getContext('webgl2', OPTIONS)
  return gl === null ? null : { surface: canvas, gl }
}

/** How much the surface grows by at least, in device pixels: glass that swells does not grow it on every frame. */
const STEP = 64

/** Makes room on the surface for a glass this size (device pixels). */
export function fit(surface: Surface, width: number, height: number): void {
  if (surface.width < width) surface.width = Math.ceil(width / STEP) * STEP
  if (surface.height < height) surface.height = Math.ceil(height / STEP) * STEP
}

/** A glass waiting to be drawn at the end of a frame (Queue): its canvas, look and pictures. */
type Pass = {
  target: HTMLCanvasElement | null
  look: LookInput | null
  back: WebGLTexture | null
  around: WebGLTexture | null
}

/** Draws one glass waiting in a Queue. */
type Draw = (target: HTMLCanvasElement, look: LookInput, back: WebGLTexture | null, around: WebGLTexture | null) => void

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

  add(target: HTMLCanvasElement, look: LookInput, back: WebGLTexture | null, around: WebGLTexture | null): void {
    let pass = this.#passes[this.#count]
    if (pass === undefined) this.#passes.push((pass = { target, look, back, around }))
    pass.target = target
    pass.look = look
    pass.back = back
    pass.around = around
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
      draw(pass.target, pass.look, pass.back, pass.around)
      pass.target = null
      pass.look = null
    }
  }
}

/** Copies the glass just drawn on the surface to its own canvas. */
export function handOff(surface: Surface, target: HTMLCanvasElement, width: number, height: number): RenderResult {
  if (target.width !== width) target.width = width
  if (target.height !== height) target.height = height
  const ctx = target.getContext('2d')
  if (ctx === null) return 'lost'
  ctx.clearRect(0, 0, width, height)
  // The glass is in the lower left corner of the surface. An OffscreenCanvas hands its drawing
  // buffer over as an ImageBitmap, which is copied from more cheaply than the canvas itself.
  if (surface instanceof HTMLCanvasElement) {
    ctx.drawImage(surface, 0, surface.height - height, width, height, 0, 0, width, height)
    return 'drawn'
  }
  const bitmap = surface.transferToImageBitmap()
  ctx.drawImage(bitmap, 0, bitmap.height - height, width, height, 0, 0, width, height)
  bitmap.close()
  return 'drawn'
}

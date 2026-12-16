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

/** A glass waiting to be drawn at the end of a frame (Renderer.open): its pictures, look and size. */
export type Pass = {
  target: HTMLCanvasElement | null
  look: LookInput | null
  back: WebGLTexture | null
  around: WebGLTexture | null
  width: number
  height: number
}

/** Copies the glass just drawn on the surface to its own canvas. */
export function handOff(surface: Surface, target: HTMLCanvasElement, width: number, height: number): RenderResult {
  if (target.width !== width) target.width = width
  if (target.height !== height) target.height = height
  const ctx = target.getContext('2d')
  if (ctx === null) return 'lost'
  ctx.clearRect(0, 0, width, height)
  // The glass is in the lower left corner of the surface.
  ctx.drawImage(surface, 0, surface.height - height, width, height, 0, 0, width, height)
  return 'drawn'
}

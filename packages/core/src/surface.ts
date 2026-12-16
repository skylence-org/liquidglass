/**
 * Where the renderer (webgl.ts) draws a glass before the glass's own canvas shows it, and how it
 * goes there.
 */

import type { LookInput } from './look.ts'
import type { RenderResult } from './webgl.ts'

/**
 * An OffscreenCanvas hands over its whole drawing buffer, with no pixel copied (an ImageBitmap,
 * shown by a `bitmaprenderer` context), so it is given each glass's exact size, when that changes:
 * glass of one size draws one after another into the same size. A canvas copied from with drawImage
 * (where no OffscreenCanvas draws WebGL2) only ever grows, and the glass is drawn into its lower
 * left corner (the viewport's origin): a canvas that changed size for each glass would be given a
 * new drawing buffer every time.
 */
export type Surface = { handed: true; canvas: OffscreenCanvas } | { handed: false; canvas: HTMLCanvasElement }

const OPTIONS: WebGLContextAttributes = { premultipliedAlpha: true, antialias: false, depth: false }

/** A surface with a WebGL2 context: an OffscreenCanvas where it can be, else a canvas; null where there is none. */
export function surfaceOf(doc: Document): { surface: Surface; gl: WebGL2RenderingContext } | null {
  const win = doc.defaultView
  if (win !== null && 'OffscreenCanvas' in win && 'ImageBitmapRenderingContext' in win) {
    const offscreen = new win.OffscreenCanvas(1, 1)
    const gl = offscreen.getContext('webgl2', OPTIONS)
    if (gl !== null) return { surface: { handed: true, canvas: offscreen }, gl }
  }
  const canvas = doc.createElement('canvas')
  const gl = canvas.getContext('webgl2', OPTIONS)
  return gl === null ? null : { surface: { handed: false, canvas }, gl }
}

/** Makes room on the surface for a glass this size (device pixels). */
export function fit({ handed, canvas }: Surface, width: number, height: number): void {
  if (handed ? canvas.width !== width : canvas.width < width) canvas.width = width
  if (handed ? canvas.height !== height : canvas.height < height) canvas.height = height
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

/**
 * Orders the first `count` passes so the surface changes size as seldom as it can: those of the
 * size it has first, then by width and height (glass of one size keeps the order it came in).
 */
export function order(passes: Pass[], count: number, { canvas }: Surface): void {
  for (let i = 1; i < count; i++) {
    const pass = passes[i]
    if (pass === undefined) break
    let j = i - 1
    for (; j >= 0 && first(pass, passes[j]!, canvas.width, canvas.height); j--) passes[j + 1] = passes[j]!
    passes[j + 1] = pass
  }
}

/** Whether pass `a` goes before `b` on a surface this size (see order). */
function first(a: Pass, b: Pass, width: number, height: number): boolean {
  const hasA = a.width === width && a.height === height
  if (hasA !== (b.width === width && b.height === height)) return hasA
  return a.width < b.width || (a.width === b.width && a.height < b.height)
}

/** Gives the glass just drawn on the surface to its own canvas. */
export function handOff(surface: Surface, target: HTMLCanvasElement, width: number, height: number): RenderResult {
  if (target.width !== width) target.width = width
  if (target.height !== height) target.height = height
  if (surface.handed) {
    const ctx = target.getContext('bitmaprenderer')
    if (ctx === null) return 'lost'
    ctx.transferFromImageBitmap(surface.canvas.transferToImageBitmap())
    return 'drawn'
  }
  const ctx = target.getContext('2d')
  if (ctx === null) return 'lost'
  ctx.clearRect(0, 0, width, height)
  // The glass is in the lower left corner of the surface.
  ctx.drawImage(surface.canvas, 0, surface.canvas.height - height, width, height, 0, 0, width, height)
  return 'drawn'
}

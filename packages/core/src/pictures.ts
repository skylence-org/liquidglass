/** The pictures of the backdrop that the glass shader reads (webgl.ts), and their textures. */

import type { Region } from './webgl.ts'

/** A picture of a part of the backdrop, and what it shows: the upload, its scale and the region. */
export type Picture = {
  texture: WebGLTexture
  framebuffer: WebGLFramebuffer
  width: number
  height: number
  shows: number[]
}

/** One glass's pictures: of what lies under it, and of what surrounds it. */
export type Pictures = { back: Picture | null; around: Picture | null }

/** A new picture, with no storage yet. */
export function made(gl: WebGL2RenderingContext): Picture | null {
  const texture = makeTexture(gl, true)
  const framebuffer = gl.createFramebuffer()
  if (texture === null || framebuffer === null) return null
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  return { texture, framebuffer, width: 0, height: 0, shows: Array.from({ length: 12 }, () => Number.NaN) }
}

/**
 * Closer than this, in CSS px, a region is where it was: glass scaled by its host is measured a
 * little differently on every frame, by rounding alone (Firefox rounds layout to 1/60 px).
 */
const SAME_PX = 0.02

const near = (a: number | undefined, b: number, by: number): boolean => a !== undefined && Math.abs(a - b) <= by

/** Whether a picture showing `shows` would show something else now; if so, it now shows that. */
export function differs(shows: number[], version: number, scale: number, region: Region): boolean {
  const { window: w, visible: v } = region
  // What SAME_PX is in texture coordinates, across and down.
  const [x, y] = [(SAME_PX * w.width) / region.width, (SAME_PX * w.height) / region.height]
  if (
    shows[0] === version &&
    shows[1] === scale &&
    shows[2] === region.width &&
    shows[3] === region.height &&
    near(shows[4], w.x, x) &&
    near(shows[5], w.y, y) &&
    near(shows[6], w.width, x) &&
    near(shows[7], w.height, y) &&
    near(shows[8], v.x, x) &&
    near(shows[9], v.y, y) &&
    near(shows[10], v.width, x) &&
    near(shows[11], v.height, y)
  )
    return false
  shows[0] = version
  shows[1] = scale
  shows[2] = region.width
  shows[3] = region.height
  shows[4] = w.x
  shows[5] = w.y
  shows[6] = w.width
  shows[7] = w.height
  shows[8] = v.x
  shows[9] = v.y
  shows[10] = v.width
  shows[11] = v.height
  return true
}

export function makeTexture(gl: WebGL2RenderingContext, mipmapped: boolean): WebGLTexture | null {
  const t = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  return t
}

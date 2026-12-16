/** The pictures of the backdrop that the glass shader reads (webgl.ts), and their textures. */

import type { BackdropSource, Region } from './webgl.ts'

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

/** A new picture, with no storage yet (mipmapped unless said otherwise). */
export function made(gl: WebGL2RenderingContext, mipmapped = true): Picture | null {
  const texture = makeTexture(gl, mipmapped)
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
  const x = (SAME_PX * w.width) / region.width
  const y = (SAME_PX * w.height) / region.height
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

/** A backdrop on the GPU; `version` counts its uploads. */
export type Uploaded = { texture: WebGLTexture; fresh: boolean; version: number }

/** The backdrop's texture (kept in `sources`), uploaded if it is new or has changed. */
export function upload(
  gl: WebGL2RenderingContext,
  sources: WeakMap<BackdropSource, Uploaded>,
  source: BackdropSource,
): Uploaded | 'tainted' | 'failed' {
  let uploaded = sources.get(source)
  if (uploaded?.fresh === true) return uploaded
  if (uploaded === undefined) {
    const created = makeTexture(gl, true)
    if (created === null) return 'failed'
    uploaded = { texture: created, fresh: false, version: 0 }
    sources.set(source, uploaded)
  }
  gl.bindTexture(gl.TEXTURE_2D, uploaded.texture)
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  } catch {
    return 'tainted'
  }
  if (gl.getError() !== gl.NO_ERROR) return 'failed'
  gl.generateMipmap(gl.TEXTURE_2D)
  uploaded.fresh = true
  uploaded.version++
  return uploaded
}

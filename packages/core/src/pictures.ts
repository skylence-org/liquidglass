/** The pictures of the backdrop that the glass shader reads (webgl.ts), and their textures. */

import type { LookInput } from './look.ts'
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

/** How long after its last draw a glass's canvas is given a new drawing buffer, in ms (see Kept). */
const COMPACT_MS = 500

/** How long after its last draw a glass gives its pictures back, in ms: at first, and at most (see Kept). */
const REST_MS = 1000
const REST_MAX_MS = 4000

/** How many glass one task draws again at most, so that no task runs long. */
const PER_TASK = 8

/** Draws a glass again as it was last drawn: into `target`, with this look and these pictures. */
type Redraw = (target: HTMLCanvasElement, look: LookInput, pictures: Pictures) => void

/** A control's own (control.ts): what draws it again as it was, and what gives back what it holds. */
export type Own = { redraw(): void; free(): void }

type Entry = Pictures & { at: number; look: LookInput | null; own: Own | null; compacted: boolean; rest: number }

/**
 * Each glass's pictures, by its canvas, and the look it was last drawn with. A glass not drawn for
 * COMPACT_MS has its canvas given a new drawing buffer and is drawn into it once more (a 2D canvas
 * drawn again and again keeps several buffers, about four in Chromium). Not drawn for its rest, it
 * gives its pictures back, most of the rest of what it holds on the GPU, and its next draw makes
 * them again: a few passes, once. A glass that wakes within its rest of having rested rests twice
 * as late the next time (REST_MAX_MS at most), so glass used now and then does not make its
 * pictures again every time. Once every glass rests, `idle` is called.
 */
export class Kept {
  readonly #gl: WebGL2RenderingContext
  readonly #win: Window
  readonly #redraw: Redraw
  readonly #idle: () => void
  readonly #glass = new Map<HTMLCanvasElement, Entry>()
  /** When each glass last rested, and how long its rest was. */
  readonly #rested = new WeakMap<HTMLCanvasElement, { at: number; rest: number }>()
  #timer = 0

  constructor(gl: WebGL2RenderingContext, win: Window, redraw: Redraw, idle: () => void) {
    this.#gl = gl
    this.#win = win
    this.#redraw = redraw
    this.#idle = idle
  }

  /** The pictures of the glass drawn into `target` on this frame, with this look. */
  of(target: HTMLCanvasElement, look: LookInput): Pictures {
    const kept = this.#entry(target)
    kept.look = look
    return kept
  }

  /** A control drawn into `target` on this frame (control.ts): it rests as glass does, by `own`. */
  hold(target: HTMLCanvasElement, own: Own): void {
    this.#entry(target).own = own
  }

  #entry(target: HTMLCanvasElement): Entry {
    const now = this.#win.performance.now()
    let kept = this.#glass.get(target)
    if (kept === undefined) {
      const rested = this.#rested.get(target)
      const rest =
        rested !== undefined && now - rested.at < rested.rest ? Math.min(2 * rested.rest, REST_MAX_MS) : REST_MS
      this.#glass.set(
        target,
        (kept = { back: null, around: null, at: now, look: null, own: null, compacted: false, rest }),
      )
    }
    kept.at = now
    kept.compacted = false
    if (this.#timer === 0) this.#timer = this.#win.setTimeout(this.#sweep, COMPACT_MS)
    return kept
  }

  /** The glass drawn into `target` is gone, or rests: its pictures go. */
  free(target: HTMLCanvasElement): void {
    const kept = this.#glass.get(target)
    if (kept === undefined) return
    this.#glass.delete(target)
    kept.own?.free()
    for (const picture of [kept.back, kept.around]) {
      if (picture === null) continue
      this.#gl.deleteTexture(picture.texture)
      this.#gl.deleteFramebuffer(picture.framebuffer)
    }
  }

  /** The context was restored: the pictures went with the old one. */
  reset(): void {
    this.#glass.clear()
  }

  /** The renderer is given back: no sweep comes after it. */
  stop(): void {
    this.#win.clearTimeout(this.#timer)
    this.#timer = 0
    this.#glass.clear()
  }

  /** Glass not drawn lately is drawn once more, then rests; runs between frames, never in one. */
  readonly #sweep = (): void => {
    this.#timer = 0
    const now = this.#win.performance.now()
    let next = Infinity
    let budget = PER_TASK
    for (const [target, kept] of this.#glass) {
      if (!kept.compacted && now - kept.at >= COMPACT_MS && budget > 0) {
        budget--
        kept.compacted = true
        if (kept.own !== null) kept.own.redraw()
        else if (kept.look !== null) this.#redraw(target, kept.look, kept)
      }
      if (kept.compacted && now - kept.at >= kept.rest) {
        this.free(target)
        this.#rested.set(target, { at: now, rest: kept.rest })
      } else next = Math.min(next, (kept.compacted ? kept.at + kept.rest : kept.at + COMPACT_MS) - now)
    }
    if (this.#glass.size === 0) this.#idle()
    else this.#timer = this.#win.setTimeout(this.#sweep, Math.max(0, next))
  }
}

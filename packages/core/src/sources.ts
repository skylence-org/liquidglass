/** The backdrops' textures (webgl.ts): uploaded once, again when they change, freed with their last glass. */

import { makeTexture } from './pictures.ts'
import type { BackdropSource } from './webgl.ts'

/**
 * Backdrops of at least this many pixels are uploaded in two halves, on two frames, so that no frame
 * carries the whole upload (Firefox: 4-6 ms for a 2560 x 1600 canvas, spike 2).
 */
const SPLIT_PX = 2_000_000

/** A backdrop on the GPU; `version` counts its uploads; `half`: its top half is in, the rest comes next frame. */
export type Uploaded = { texture: WebGLTexture; fresh: boolean; version: number; half: boolean; size: string }

/** The backdrops' textures, and the source each glass is drawn from: a texture goes with the last glass that used it. */
export class Sources {
  readonly #gl: WebGL2RenderingContext
  #uploaded = new WeakMap<BackdropSource, Uploaded>()
  readonly #of = new Map<HTMLCanvasElement, BackdropSource>()

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl
  }

  /** The backdrop has changed: it is uploaded again (from the top) before it is next drawn. */
  invalidate(source: BackdropSource): void {
    const uploaded = this.#uploaded.get(source)
    if (uploaded === undefined) return
    uploaded.fresh = false
    uploaded.half = false
  }

  /**
   * The texture of `source` for the glass drawn into `target`, uploaded if it is new or has changed.
   * A large one (unless `whole`) comes in two halves: 'pending' after the first, the texture after
   * the second, on the next frame.
   */
  upload(
    target: HTMLCanvasElement,
    source: BackdropSource,
    whole: boolean,
  ): Uploaded | 'tainted' | 'failed' | 'pending' {
    const before = this.#of.get(target)
    if (before !== source) {
      this.#of.set(target, source)
      if (before !== undefined) this.#release(before)
    }
    const gl = this.#gl
    let uploaded = this.#uploaded.get(source)
    if (uploaded?.fresh === true) return uploaded
    if (uploaded === undefined) {
      const created = makeTexture(gl, true)
      if (created === null) return 'failed'
      uploaded = { texture: created, fresh: false, version: 0, half: false, size: '' }
      this.#uploaded.set(source, uploaded)
    }
    gl.bindTexture(gl.TEXTURE_2D, uploaded.texture)
    const [width, height] =
      'naturalWidth' in source ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height]
    const top = Math.ceil(height / 2)
    try {
      if (whole || width * height < SPLIT_PX) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
        uploaded.size = ''
      } else if (uploaded.half) {
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, top)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, width, height - top, gl.RGBA, gl.UNSIGNED_BYTE, source)
        uploaded.half = false
      } else {
        this.#store(uploaded, width, height)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, top, gl.RGBA, gl.UNSIGNED_BYTE, source)
        uploaded.half = true
      }
    } catch {
      return 'tainted'
    } finally {
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
    }
    if (gl.getError() !== gl.NO_ERROR) return 'failed'
    if (uploaded.half) return 'pending'
    gl.generateMipmap(gl.TEXTURE_2D)
    uploaded.fresh = true
    uploaded.version++
    return uploaded
  }

  /** Storage for a picture this size, made again only for a new size: a later take uploads into it. */
  #store(uploaded: Uploaded, width: number, height: number): void {
    if (uploaded.size === `${width}x${height}`) return
    this.#gl.texImage2D(
      this.#gl.TEXTURE_2D,
      0,
      this.#gl.RGBA,
      width,
      height,
      0,
      this.#gl.RGBA,
      this.#gl.UNSIGNED_BYTE,
      null,
    )
    uploaded.size = `${width}x${height}`
  }

  /** The glass drawn into `target` is gone. */
  forget(target: HTMLCanvasElement): void {
    const source = this.#of.get(target)
    if (source === undefined) return
    this.#of.delete(target)
    this.#release(source)
  }

  /** The context was restored: the textures went with the old one. */
  reset(): void {
    this.#uploaded = new WeakMap()
    this.#of.clear()
  }

  /** `source`'s texture goes once no glass is drawn from it. */
  #release(source: BackdropSource): void {
    for (const used of this.#of.values()) if (used === source) return
    const uploaded = this.#uploaded.get(source)
    if (uploaded === undefined) return
    this.#gl.deleteTexture(uploaded.texture)
    this.#uploaded.delete(source)
  }
}

/*!
 * Ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass, ce60ac1). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The frost's own pass (the engine's FROST_PASS, card-look.ts frostPassOf): frost is 32 readings
 * of the backdrop for every pixel of the glass, most of what the GPU does for a frosted card. On
 * large, softly frosted glass it is first drawn into a smaller picture, which the glass then reads
 * but along its rim. One picture serves every glass of the renderer; it only grows, as in the
 * engine it is ported from, and goes once no glass frosts in a pass of its own (Renderer.forget).
 */

import { frostPassOf } from './card-look.ts'
import type { LookInput } from './look.ts'
import { made, type Picture } from './pictures.ts'
import type { Program } from './uniforms.ts'

/** Draws a full-screen pass into a framebuffer (null: the surface) this size. */
type Draw = (framebuffer: WebGLFramebuffer | null, width: number, height: number) => void

export class FrostPass {
  readonly #gl: WebGL2RenderingContext
  #picture: Picture | null = null
  /** The GPU cannot draw into the picture (checkFramebufferStatus): no frost has a pass of its own. */
  #broken = false

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl
  }

  /** The context was restored: the picture went with the old one. */
  reset(): void {
    this.#picture = null
    this.#broken = false
  }

  /**
   * Draws the frost of this glass (its uniforms written, `blank` on texture unit 3) into the
   * picture, where it takes a pass of its own, and tells the glass shader to read it. Returns the
   * picture's texture, for texture unit 3, or null where the glass frosts in one pass.
   */
  draw(
    look: LookInput,
    glass: Program,
    width: number,
    height: number,
    blank: WebGLTexture,
    pass: Draw,
  ): WebGLTexture | null {
    const gl = this.#gl
    const frost = frostPassOf(look, width, height)
    // Making room binds the picture, on unit 3: the pass samples units 0 to 2 and must not read what it draws into.
    gl.activeTexture(gl.TEXTURE3)
    const picture = frost === null ? null : this.#room(frost.width, frost.height)
    gl.bindTexture(gl.TEXTURE_2D, blank)
    if (frost === null || picture === null) {
      glass.put('uFrostPass', 0, 1, 0, 0)
      return null
    }
    const { texel } = frost
    const sx = 1 / (texel * picture.width)
    const sy = 1 / (texel * picture.height)
    glass.put('uFrostPass', 1, texel, sx, sy)
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.framebuffer)
    // Nothing of what it held is kept: a GPU that draws in tiles need not load it back.
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0])
    pass(picture.framebuffer, frost.width, frost.height)
    glass.put('uFrostPass', 2, texel, sx, sy)
    return picture.texture
  }

  /** The picture, with room for `width` × `height` texels; null where the GPU makes none. */
  #room(width: number, height: number): Picture | null {
    const gl = this.#gl
    if (this.#broken) return null
    const kept = this.#picture
    if (kept !== null && kept.width >= width && kept.height >= height) return kept
    const picture = made(gl, false)
    if (picture === null) return null
    picture.width = Math.max(width, kept?.width ?? 0)
    picture.height = Math.max(height, kept?.height ?? 0)
    gl.bindTexture(gl.TEXTURE_2D, picture.texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, picture.width, picture.height)
    if (kept !== null) {
      gl.deleteTexture(kept.texture)
      gl.deleteFramebuffer(kept.framebuffer)
    }
    this.#picture = picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.framebuffer)
    // Asked once for each size the picture grows to (the answer waits for the GPU), as the engine
    // does: where the GPU cannot draw into it, the glass frosts in one pass from then on.
    this.#broken = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE
    return this.#broken ? null : picture
  }

  /** No glass draws its frost in a pass of its own any more: the picture goes, made again when one does. */
  release(): void {
    const kept = this.#picture
    this.#picture = null
    if (kept === null) return
    this.#gl.deleteTexture(kept.texture)
    this.#gl.deleteFramebuffer(kept.framebuffer)
  }
}

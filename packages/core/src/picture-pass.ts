import { differs, made, type Picture } from './pictures.ts'
import type { Region } from './render-job.ts'
import { BLIT } from './shaders.ts'
import type { Uploaded } from './sources.ts'
import { program, type Program } from './uniforms.ts'

/** What the pass needs of the renderer (webgl.ts): to use a program, to bind a texture unit, and a pass into a framebuffer. */
export type Hands = {
  use(program: Program): Program
  bind(unit: number, texture: WebGLTexture): void
  pass(framebuffer: WebGLFramebuffer | null, width: number, height: number): void
}

/** Draws the pictures of a backdrop that the glass shader reads: a region of it, at the size the shader assumes. */
export class PicturePass {
  readonly #gl: WebGL2RenderingContext
  readonly #hands: Hands
  #blit: Program | null = null

  constructor(gl: WebGL2RenderingContext, hands: Hands) {
    this.#gl = gl
    this.#hands = hands
  }

  /** The context is new (or lost and restored): the blit program is made again. */
  reset(): void {
    this.#blit = program(this.#gl, BLIT)
  }

  /**
   * A glass's picture of a region of the backdrop (scale: its pixels per CSS px), mipmapped and
   * exactly this size, which the shader assumes: the one it has, drawn again only if it showed
   * something else, or a new one (null where the GPU makes none).
   */
  take(
    kept: Picture | null,
    source: Uploaded,
    region: Region,
    width: number,
    height: number,
    scale: number,
  ): Picture | null {
    const gl = this.#gl
    const picture = kept ?? made(gl)
    if (picture === null) return null
    if (picture.width !== width || picture.height !== height) {
      gl.bindTexture(gl.TEXTURE_2D, picture.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      picture.width = width
      picture.height = height
      picture.shows[0] = Number.NaN
    }
    if (!differs(picture.shows, source.version, scale, region)) return picture
    if (this.#blit === null) return null
    const { put } = this.#hands.use(this.#blit)
    const { window: w, visible: v } = region
    put('source', 0)
    put('size', width, height)
    put('scale', scale)
    put('regionSize', region.width, region.height)
    put('window', w.x, w.y, w.width, w.height)
    put('visible', v.x, v.y, v.width, v.height)
    this.#hands.bind(0, source.texture)
    this.#hands.pass(picture.framebuffer, width, height)
    this.#hands.bind(0, picture.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    return picture
  }
}

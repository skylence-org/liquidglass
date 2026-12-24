/**
 * The second program of the webgl2 tier's renderer (webgl.ts): Liquid Glass UI's controls' lens
 * shader (switch-shader.ts), drawn as their renderer draws it. It reads a picture the control
 * paints itself with Canvas2D (the layer: a switch's track) and a foreground, which no switch
 * paints (the renderer's blank texture stands in for it). Its uniforms are one std140 block, sent
 * whole on every draw, and the quad is theirs: six corners whose two triangles meet on the
 * diagonal theirs did (a strip meets on the other, which moves fwidth() and the varyings by a
 * rounding on that line).
 */

import { FRAGMENT, QUAD, UNIFORMS, VERTEX } from './switch-shader.ts'
import type { LensBlock } from './switch-look.ts'

type Member = (typeof UNIFORMS)[number]

export class ControlPass {
  readonly program: WebGLProgram
  readonly #gl: WebGL2RenderingContext
  readonly #quad: WebGLVertexArrayObject
  readonly #buffer: WebGLBuffer
  /** Where each member of the block starts, in floats, and the block as it is sent. */
  readonly #at: Record<Member, number>
  readonly #block: Float32Array

  /** Null where the program does not link (or the context is lost). Leaves the program in use. */
  static create(gl: WebGL2RenderingContext): ControlPass | null {
    const program = gl.createProgram()
    const shaders: WebGLShader[] = []
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)
      if (shader === null) break
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      shaders.push(shader)
    }
    gl.bindAttribLocation(program, 0, 'aPos')
    gl.bindAttribLocation(program, 1, 'aUv')
    gl.linkProgram(program)
    const linked = shaders.length === 2 && gl.getProgramParameter(program, gl.LINK_STATUS) === true
    // Linked or not, the shaders are not needed any more; a program that did not link goes too.
    for (const shader of shaders) {
      gl.detachShader(program, shader)
      gl.deleteShader(shader)
    }
    if (linked) return new ControlPass(gl, program)
    gl.deleteProgram(program)
    return null
  }

  private constructor(gl: WebGL2RenderingContext, program: WebGLProgram) {
    this.#gl = gl
    this.program = program
    gl.useProgram(program)
    this.#quad = gl.createVertexArray()
    gl.bindVertexArray(this.#quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8)
    const lens = gl.getUniformBlockIndex(program, 'Lens')
    gl.uniformBlockBinding(program, lens, 0)
    const indices = gl.getUniformIndices(program, [...UNIFORMS]) ?? []
    const offsets: unknown = gl.getActiveUniforms(program, indices, gl.UNIFORM_OFFSET)
    const at = Array.isArray(offsets) ? offsets.map(Number) : []
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    this.#at = Object.fromEntries(UNIFORMS.map((name, i) => [name, (at[i] ?? 0) / 4])) as Record<Member, number>
    this.#block = new Float32Array(
      Number(gl.getActiveUniformBlockParameter(program, lens, gl.UNIFORM_BLOCK_DATA_SIZE)) / 4,
    )
    this.#buffer = gl.createBuffer()
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.#buffer)
    gl.bufferData(gl.UNIFORM_BUFFER, this.#block.byteLength, gl.DYNAMIC_DRAW)
    gl.uniform1i(gl.getUniformLocation(program, 'uBack'), 0)
    gl.uniform1i(gl.getUniformLocation(program, 'uFront'), 1)
  }

  /**
   * Uploads a painted layer into `texture` with its mipmaps (the blur reads them), as their
   * renderer does: top row at v = 1, colour multiplied by alpha, no colour conversion. The pixel
   * store is put back as the glass's own uploads expect it. `at`: the layer is a part of what the
   * texture holds, and its lower left corner goes there (texels, from the texture's lower left).
   */
  upload(texture: WebGLTexture, layer: HTMLCanvasElement, at: { x: number; y: number } | null): void {
    const gl = this.#gl
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    if (at === null) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, layer)
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, at.x, at.y, gl.RGBA, gl.UNSIGNED_BYTE, layer)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  /** Draws the lens (the program in use) into the lower left `width` x `height` device px of the drawing buffer. */
  draw(u: LensBlock, back: WebGLTexture, front: WebGLTexture, width: number, height: number): void {
    const gl = this.#gl
    const at = this.#at
    const block = this.#block
    block.set(u.uSize, at.uSize)
    block[at.uUnit] = u.uUnit
    block[at.uDevicePx] = u.uDevicePx
    block[at.uBlurShift] = u.uBlurShift
    block.set(u.uCenter, at.uCenter)
    block.set(u.uHalf, at.uHalf)
    block[at.uRadius] = u.uRadius
    block[at.uBevel] = u.uBevel
    block[at.uRefract] = u.uRefract
    block[at.uMag] = u.uMag
    block[at.uDisp] = u.uDisp
    block[at.uBlurC] = u.uBlurC
    block[at.uBlurE] = u.uBlurE
    block[at.uFrost] = u.uFrost
    block[at.uRim] = u.uRim
    block[at.uCaustic] = u.uCaustic
    block[at.uInner] = u.uInner
    block[at.uTopRefl] = u.uTopRefl
    block[at.uShOp] = u.uShOp
    block[at.uShSoft] = u.uShSoft
    block[at.uShOff] = u.uShOff
    block.set(u.uStretch, at.uStretch)
    block.set(u.uShift, at.uShift)
    block.set(u.uFrostCenter, at.uFrostCenter)
    block.set(u.uFrostEdge, at.uFrostEdge)
    block.set(u.uSurface, at.uSurface)
    block[at.uLensOn] = u.uLensOn
    block.set(u.uLightDir, at.uLightDir)
    block[at.uLightMix] = u.uLightMix
    block.set(u.uLight, at.uLight)
    block[at.uFgHide] = u.uFgHide
    gl.bindVertexArray(this.#quad)
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.#buffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, block)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, back)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, front)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }
}

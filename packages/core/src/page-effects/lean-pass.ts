/**
 * The page lean's program (lean.ts) on the webgl2 tier's one renderer (webgl.ts, `borrow`): Liquid
 * Glass UI's gather shader (lean-shader.ts), its full-screen triangle, and the picture of the page
 * it reads. Drawn, as theirs, over the whole field; here only the part of it that shows is drawn,
 * into the lower left corner of the renderer's surface.
 */

import type { Surface } from '../surface.ts'
import type { Internal } from '../internal.ts'
import type { Part } from './lean-math.ts'
import { FRAGMENT, VERTEX } from './lean-shader.ts'

const NAMES = [
  'uAt',
  'uView',
  'uRes',
  'uDpr',
  'uO',
  'uSpan',
  'uReach',
  'uScale',
  'uGather',
  'uHaze',
  'uFront',
  'uWidth',
  'uRing',
  'uLean',
  'uWave',
  'uSplit',
  'uKeep',
  'uKeepR',
  'uKeepSoft',
] as const

export type Uniform = (typeof NAMES)[number]

/** Every uniform of a frame, by name: one number, or two or four. */
export type Uniforms = Record<Uniform, readonly number[]>

export class LeanPass {
  readonly #gl: WebGL2RenderingContext
  readonly #fit: (surface: Surface, width: number, height: number) => void
  readonly #program: WebGLProgram
  readonly #triangle: WebGLVertexArrayObject
  readonly #at: Map<Uniform, WebGLUniformLocation>

  /** Null where the program does not link (or the context is lost). */
  static create(gl: WebGL2RenderingContext, fit: Internal['fit']): LeanPass | null {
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
    gl.linkProgram(program)
    const linked = shaders.length === 2 && gl.getProgramParameter(program, gl.LINK_STATUS) === true
    for (const shader of shaders) {
      gl.detachShader(program, shader)
      gl.deleteShader(shader)
    }
    if (linked) return new LeanPass(gl, program, fit)
    gl.deleteProgram(program)
    return null
  }

  private constructor(gl: WebGL2RenderingContext, program: WebGLProgram, fit: Internal['fit']) {
    this.#gl = gl
    this.#fit = fit
    this.#program = program
    this.#triangle = gl.createVertexArray()
    gl.bindVertexArray(this.#triangle)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.#at = new Map()
    for (const name of NAMES) {
      const at = gl.getUniformLocation(program, name)
      if (at !== null) this.#at.set(name, at)
    }
  }

  /**
   * A picture of the page into `texture` (made when null), with every mip level (the haze reads
   * them): its top row at v = 0, as theirs. Returns the texture, null where the GPU makes none.
   */
  upload(texture: WebGLTexture | null, source: HTMLCanvasElement | ImageData): WebGLTexture | null {
    const gl = this.#gl
    const made = texture ?? gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, made)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    return made
  }

  /**
   * Draws `part` of a field `width` × `height` device px into the lower left corner of the
   * surface, from the picture in `texture`, with these uniforms.
   */
  draw(surface: Surface, texture: WebGLTexture, uniforms: Uniforms, part: Part, width: number, height: number): void {
    const gl = this.#gl
    const w = part.x1 - part.x0
    const h = part.y1 - part.y0
    this.#fit(surface, w, h)
    gl.useProgram(this.#program)
    for (const [name, at] of this.#at) {
      const v = uniforms[name]
      if (v.length === 1) gl.uniform1f(at, v[0] ?? 0)
      else if (v.length === 2) gl.uniform2f(at, v[0] ?? 0, v[1] ?? 0)
      else gl.uniform4f(at, v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, v[3] ?? 0)
    }
    gl.bindVertexArray(this.#triangle)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    // The whole field, placed so that `part` falls on the lower left w × h of the surface.
    gl.viewport(-part.x0, part.y1 - height, width, height)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

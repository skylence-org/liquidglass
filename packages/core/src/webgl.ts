/**
 * The WebGL2 renderer behind the webgl2 tier: one context for every glass of a page (browsers keep
 * about 16 per page, and the app may want its own), drawing each glass into the glass's own 2D
 * canvas. Each backdrop is uploaded once, and again only when it changes. Per glass, the part of
 * it under the glass is drawn into a picture the glass's size, which the glass shader reads.
 */

import { FRAGMENT } from './glass-shader.ts'
import { deviceSize, lookUniforms, SAMPLERS, type LookInput, type Uniform } from './look.ts'
import type { Box } from './mapping.ts'
import { BLIT, VERTEX } from './shaders.ts'

/** What a glass can refract: an image or a canvas on the page. */
export type BackdropSource = HTMLImageElement | HTMLCanvasElement

/** One glass's frame: where it reads the backdrop (texture coordinates) and its look. */
export type RenderJob = { window: Box; visible: Box; look: LookInput }

/** 'failed': the GPU would not take the backdrop (larger than it can hold, out of memory). */
export type RenderResult = 'drawn' | 'tainted' | 'failed' | 'lost'

type Program = { program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation | null> }
type Target = { texture: WebGLTexture; framebuffer: WebGLFramebuffer; width: number; height: number }
type Uploaded = { texture: WebGLTexture; fresh: boolean }

export class Renderer {
  readonly canvas: HTMLCanvasElement
  readonly #gl: WebGL2RenderingContext
  #blit: Program | null = null
  #glass: Program | null = null
  #quad: WebGLVertexArrayObject | null = null
  #blank: WebGLTexture | null = null
  #back: Target | null = null
  #sources = new WeakMap<BackdropSource, Uploaded>()
  #lost = false
  readonly #listeners = new Set<(lost: boolean) => void>()

  /** Null where the browser gives no WebGL2 context. */
  static create(doc: Document): Renderer | null {
    const canvas = doc.createElement('canvas')
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false })
    return gl === null ? null : new Renderer(canvas, gl)
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas
    this.#gl = gl
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.#lost = true
      for (const listener of this.#listeners) listener(true)
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.#lost = false
      this.#setup()
      for (const listener of this.#listeners) listener(false)
    })
    this.#setup()
  }

  get lost(): boolean {
    return this.#lost
  }

  /** Hears the context go (true) and come back (false). Returns what stops listening. */
  onContext(listener: (lost: boolean) => void): () => void {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }

  /** The backdrop has changed: it is uploaded again before it is next drawn. */
  invalidate(source: BackdropSource): void {
    const uploaded = this.#sources.get(source)
    if (uploaded !== undefined) uploaded.fresh = false
  }

  /** Draws one glass into its canvas. */
  draw(target: HTMLCanvasElement, source: BackdropSource, job: RenderJob): RenderResult {
    if (this.#lost || this.#blit === null || this.#glass === null) return 'lost'
    const uploaded = this.#upload(source)
    if (!(uploaded instanceof WebGLTexture)) return uploaded
    const [width, height] = deviceSize(job.look)
    const back = this.#ensureBack(width, height)
    if (back === null) return 'failed'
    const gl = this.#gl
    gl.bindVertexArray(this.#quad)
    this.#use(this.#blit, {
      source: 0,
      size: [width, height],
      dpr: job.look.dpr,
      glassSize: [job.look.width, job.look.height],
      window: [job.window.x, job.window.y, job.window.width, job.window.height],
      visible: [job.visible.x, job.visible.y, job.visible.width, job.visible.height],
    })
    this.#bind(0, uploaded)
    this.#pass(back.framebuffer, width, height)
    this.#bind(0, back.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
    this.#use(this.#glass, lookUniforms(job.look))
    for (const unit of [1, 2, 3]) if (this.#blank !== null) this.#bind(unit, this.#blank)
    this.#pass(null, width, height)
    return copy(this.canvas, target, width, height)
  }

  /** Gives the context back. The renderer is unusable afterwards. */
  dispose(): void {
    this.#listeners.clear()
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  #setup(): void {
    const gl = this.#gl
    this.#blit = program(gl, BLIT)
    this.#glass = program(gl, FRAGMENT)
    this.#back = null
    this.#sources = new WeakMap()
    this.#blank = makeTexture(gl, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    this.#quad = gl.createVertexArray()
    gl.bindVertexArray(this.#quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  }

  /** The backdrop's texture, uploaded if it is new or has changed. */
  #upload(source: BackdropSource): WebGLTexture | 'tainted' | 'failed' {
    const gl = this.#gl
    let uploaded = this.#sources.get(source)
    if (uploaded?.fresh === true) return uploaded.texture
    if (uploaded === undefined) {
      const created = makeTexture(gl, true)
      if (created === null) return 'failed'
      uploaded = { texture: created, fresh: false }
      this.#sources.set(source, uploaded)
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
    return uploaded.texture
  }

  /** The picture of the backdrop under the glass: exactly the canvas's size, which the shader assumes. */
  #ensureBack(width: number, height: number): Target | null {
    const gl = this.#gl
    if (this.#back?.width === width && this.#back.height === height) return this.#back
    if (this.#back !== null) {
      gl.deleteTexture(this.#back.texture)
      gl.deleteFramebuffer(this.#back.framebuffer)
    }
    const made = makeTexture(gl, true)
    const framebuffer = gl.createFramebuffer()
    if (made === null || framebuffer === null) return null
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0)
    this.#back = { texture: made, framebuffer, width, height }
    return this.#back
  }

  #use(p: Program, values: Record<string, Uniform>): void {
    const gl = this.#gl
    gl.useProgram(p.program)
    for (const [name, value] of Object.entries(values)) {
      if (!p.uniforms.has(name)) p.uniforms.set(name, gl.getUniformLocation(p.program, name))
      const at = p.uniforms.get(name) ?? null
      if (at === null) continue
      if (typeof value === 'number') {
        if (name in SAMPLERS || name === 'source') gl.uniform1i(at, value)
        else gl.uniform1f(at, value)
      } else if (value.length === 2) gl.uniform2fv(at, value)
      else if (value.length === 3) gl.uniform3fv(at, value)
      else gl.uniform4fv(at, value)
    }
  }

  #bind(unit: number, t: WebGLTexture): void {
    this.#gl.activeTexture(this.#gl.TEXTURE0 + unit)
    this.#gl.bindTexture(this.#gl.TEXTURE_2D, t)
  }

  #pass(framebuffer: WebGLFramebuffer | null, width: number, height: number): void {
    const gl = this.#gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.viewport(0, 0, width, height)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

function copy(from: HTMLCanvasElement, target: HTMLCanvasElement, width: number, height: number): RenderResult {
  if (target.width !== width || target.height !== height) {
    target.width = width
    target.height = height
  }
  const ctx = target.getContext('2d')
  if (ctx === null) return 'lost'
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(from, 0, 0)
  return 'drawn'
}

function makeTexture(gl: WebGL2RenderingContext, mipmapped: boolean): WebGLTexture | null {
  const t = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  return t
}

function program(gl: WebGL2RenderingContext, fragment: string): Program | null {
  const p = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (shader === null) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(p, shader)
  }
  gl.bindAttribLocation(p, 0, 'a')
  gl.linkProgram(p)
  if (gl.getProgramParameter(p, gl.LINK_STATUS) !== true) return null
  return { program: p, uniforms: new Map() }
}

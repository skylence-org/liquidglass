/**
 * The WebGL2 renderer behind the webgl2 tier: one context for every glass of a page (browsers keep
 * about 16 per page, and the app may want its own), drawing each glass into the glass's own 2D
 * canvas. Each backdrop is uploaded once, and again only when it changes. Per glass, the part of
 * it under the glass is drawn into a picture the glass's size, which the glass shader reads. The
 * pictures are kept by size, so glasses of different sizes drawn on one frame (or glass that
 * swells) do not make new ones on every frame, and the context's canvas only ever grows.
 */

import { FRAGMENT } from './glass-shader.ts'
import { AROUND_SCALE, aroundSize, deviceSize, lookUniforms, SAMPLERS, type LookInput, type Uniform } from './look.ts'
import type { Box } from './mapping.ts'
import { BLIT, VERTEX } from './shaders.ts'

/** What a glass can refract: an image or a canvas on the page. */
export type BackdropSource = HTMLImageElement | HTMLCanvasElement

/** A part of the page to picture: where it lies in the backdrop (texture coordinates) and its size in CSS px. */
export type Region = { window: Box; visible: Box; width: number; height: number }

/**
 * One glass's frame: what lies under its canvas, what surrounds it, and its look. Tinted glass
 * shows neither (its look says so), and has neither.
 */
export type RenderJob = { back?: Region | undefined; around?: Region | undefined; look: LookInput }

/** 'failed': the GPU would not take the backdrop (larger than it can hold, out of memory). */
export type RenderResult = 'drawn' | 'tainted' | 'failed' | 'lost'

type Program = { program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation | null> }
type Target = { texture: WebGLTexture; framebuffer: WebGLFramebuffer; width: number; height: number }
type Uploaded = { texture: WebGLTexture; fresh: boolean }

/** How many pictures of each kind are kept, by size: enough for a few glasses swelling at once. */
const KEPT = 8

export class Renderer {
  readonly canvas: HTMLCanvasElement
  readonly #gl: WebGL2RenderingContext
  #blit: Program | null = null
  #glass: Program | null = null
  #quad: WebGLVertexArrayObject | null = null
  #blank: WebGLTexture | null = null
  #back = new Map<string, Target>()
  #around = new Map<string, Target>()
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

  /** Draws one glass into its canvas: from the backdrop, or (tinted glass) from its look alone. */
  draw(target: HTMLCanvasElement, source: BackdropSource | null, job: RenderJob): RenderResult {
    if (this.#lost || this.#blit === null || this.#glass === null) return 'lost'
    const [width, height] = deviceSize(job.look)
    this.#gl.bindVertexArray(this.#quad)
    let back = this.#blank
    let around = this.#blank
    if (source !== null && job.back !== undefined && job.around !== undefined) {
      const uploaded = this.#upload(source)
      if (!(uploaded instanceof WebGLTexture)) return uploaded
      const [aw, ah] = aroundSize(job.look)
      const backPicture = this.#target(this.#back, width, height)
      const aroundPicture = this.#target(this.#around, aw, ah)
      if (backPicture === null || aroundPicture === null) return 'failed'
      this.#picture(uploaded, job.back, backPicture, job.look.dpr)
      this.#picture(uploaded, job.around, aroundPicture, AROUND_SCALE)
      back = backPicture.texture
      around = aroundPicture.texture
    }
    // The glass is drawn into the canvas's lower left corner (the viewport's origin): a canvas that
    // changed size for each glass would be given a new drawing buffer every time.
    if (this.canvas.width < width) this.canvas.width = width
    if (this.canvas.height < height) this.canvas.height = height
    this.#use(this.#glass, lookUniforms(job.look))
    if (back !== null) this.#bind(0, back)
    if (this.#blank !== null) this.#bind(1, this.#blank)
    if (around !== null) this.#bind(2, around)
    if (this.#blank !== null) this.#bind(3, this.#blank)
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
    // (The context's objects went with it: nothing to delete.)
    this.#back.clear()
    this.#around.clear()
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

  /** Draws a region of the backdrop into a picture (scale: its pixels per CSS px), mipmapped. */
  #picture(source: WebGLTexture, region: Region, into: Target, scale: number): void {
    this.#use(this.#blit!, {
      source: 0,
      size: [into.width, into.height],
      scale,
      regionSize: [region.width, region.height],
      window: [region.window.x, region.window.y, region.window.width, region.window.height],
      visible: [region.visible.x, region.visible.y, region.visible.width, region.visible.height],
    })
    this.#bind(0, source)
    this.#pass(into.framebuffer, into.width, into.height)
    this.#bind(0, into.texture)
    this.#gl.generateMipmap(this.#gl.TEXTURE_2D)
  }

  /**
   * A picture exactly this size, which the shader assumes: one kept from before, or a new one. The
   * one used longest ago goes once more than KEPT are kept.
   */
  #target(kept: Map<string, Target>, width: number, height: number): Target | null {
    const gl = this.#gl
    const key = `${width}x${height}`
    const found = kept.get(key)
    if (found !== undefined) {
      kept.delete(key)
      kept.set(key, found)
      return found
    }
    for (const [old, target] of kept) {
      if (kept.size < KEPT) break
      gl.deleteTexture(target.texture)
      gl.deleteFramebuffer(target.framebuffer)
      kept.delete(old)
    }
    const made = makeTexture(gl, true)
    const framebuffer = gl.createFramebuffer()
    if (made === null || framebuffer === null) return null
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0)
    const target = { texture: made, framebuffer, width, height }
    kept.set(key, target)
    return target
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
  // The glass is in the lower left corner of the context's canvas.
  ctx.drawImage(from, 0, from.height - height, width, height, 0, 0, width, height)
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

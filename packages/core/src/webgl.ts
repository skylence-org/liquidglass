/**
 * The WebGL2 renderer behind the webgl2 tier: one context for every glass of a page (browsers keep
 * about 16 per page, and the app may want its own), drawing each glass into the glass's own 2D
 * canvas. Each backdrop is uploaded once, and again only when it changes. Per glass, the parts of
 * it under the glass and around it are drawn into pictures, which the glass shader reads. Each
 * glass keeps its own, drawn again only when what they show changes: glass that is drawn again for
 * its light alone draws no picture. The context's canvas only ever grows.
 */

import { FRAGMENT } from './glass-shader.ts'
import { AROUND_SCALE, deviceHeight, deviceWidth, writeLook, type LookInput, type Put } from './look.ts'
import type { Box } from './mapping.ts'
import { differs, made, makeTexture, type Picture, type Pictures } from './pictures.ts'
import { BLIT, VERTEX } from './shaders.ts'
import { setter } from './uniforms.ts'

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

/**
 * A program, and what sets its uniforms by name: only those whose value changed since they were
 * last set (a uniform keeps its value in its program, whichever glass it was set for).
 */
type Program = { program: WebGLProgram; put: Put }
/** A backdrop on the GPU; `version` counts its uploads. */
type Uploaded = { texture: WebGLTexture; fresh: boolean; version: number }

export class Renderer {
  readonly canvas: HTMLCanvasElement
  readonly #gl: WebGL2RenderingContext
  #blit: Program | null = null
  #glass: Program | null = null
  #quad: WebGLVertexArrayObject | null = null
  #blank: WebGLTexture | null = null
  #pictures = new WeakMap<HTMLCanvasElement, Pictures>()
  #current: WebGLProgram | null = null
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
    const width = deviceWidth(job.look)
    const height = deviceHeight(job.look)
    this.#gl.bindVertexArray(this.#quad)
    let back = this.#blank
    let around = this.#blank
    if (source !== null && job.back !== undefined && job.around !== undefined) {
      const uploaded = this.#upload(source)
      if (typeof uploaded === 'string') return uploaded
      let kept = this.#pictures.get(target)
      if (kept === undefined) this.#pictures.set(target, (kept = { back: null, around: null }))
      const { around: region } = job
      kept.back = this.#picture(kept.back, uploaded, job.back, width, height, job.look.dpr)
      const [aw, ah] = [Math.round(region.width * AROUND_SCALE), Math.round(region.height * AROUND_SCALE)]
      kept.around = this.#picture(kept.around, uploaded, region, aw, ah, AROUND_SCALE)
      if (kept.back === null || kept.around === null) return 'failed'
      back = kept.back.texture
      around = kept.around.texture
    }
    // The glass is drawn into the canvas's lower left corner (the viewport's origin): a canvas that
    // changed size for each glass would be given a new drawing buffer every time.
    if (this.canvas.width < width) this.canvas.width = width
    if (this.canvas.height < height) this.canvas.height = height
    this.#use(this.#glass)
    writeLook(job.look, this.#glass.put)
    if (back !== null) this.#bind(0, back)
    if (this.#blank !== null) this.#bind(1, this.#blank)
    if (around !== null) this.#bind(2, around)
    if (this.#blank !== null) this.#bind(3, this.#blank)
    this.#pass(null, width, height)
    return copy(this.canvas, target, width, height)
  }

  /** The glass drawn into `target` is gone: its pictures go too. */
  forget(target: HTMLCanvasElement): void {
    const kept = this.#pictures.get(target)
    this.#pictures.delete(target)
    for (const picture of [kept?.back, kept?.around]) {
      if (picture === null || picture === undefined) continue
      this.#gl.deleteTexture(picture.texture)
      this.#gl.deleteFramebuffer(picture.framebuffer)
    }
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
    this.#pictures = new WeakMap()
    this.#current = null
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
  #upload(source: BackdropSource): Uploaded | 'tainted' | 'failed' {
    const gl = this.#gl
    let uploaded = this.#sources.get(source)
    if (uploaded?.fresh === true) return uploaded
    if (uploaded === undefined) {
      const created = makeTexture(gl, true)
      if (created === null) return 'failed'
      uploaded = { texture: created, fresh: false, version: 0 }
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
    uploaded.version++
    return uploaded
  }

  /**
   * A glass's picture of a region of the backdrop (scale: its pixels per CSS px), mipmapped and
   * exactly this size, which the shader assumes: the one it has, drawn again only if it showed
   * something else, or a new one (null where the GPU makes none).
   */
  #picture(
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
    const { put } = this.#use(this.#blit!)
    const { window: w, visible: v } = region
    put('source', 0)
    put('size', width, height)
    put('scale', scale)
    put('regionSize', region.width, region.height)
    put('window', w.x, w.y, w.width, w.height)
    put('visible', v.x, v.y, v.width, v.height)
    this.#bind(0, source.texture)
    this.#pass(picture.framebuffer, width, height)
    this.#bind(0, picture.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    return picture
  }

  #use(p: Program): Program {
    if (this.#current !== p.program) this.#gl.useProgram(p.program)
    this.#current = p.program
    return p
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
  return { program: p, put: setter(gl, p) }
}

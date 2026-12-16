/**
 * The WebGL2 renderer behind the webgl2 tier: one context for every glass of a page (browsers keep
 * about 16 per page, and the app may want its own), drawing each glass into the glass's own 2D
 * canvas. Each backdrop is uploaded once, and again only when it changes. Per glass, the parts of
 * it under the glass and around it are drawn into pictures, which the glass shader reads. Each
 * glass keeps its own, drawn again only when what they show changes: glass that is drawn again for
 * its light alone draws no picture. Where the browser draws WebGL2 into an OffscreenCanvas, the
 * glass is handed to its canvas as an ImageBitmap (a `bitmaprenderer` context), with no pixel
 * copied; elsewhere it is copied there with drawImage.
 */

import { FRAGMENT } from './glass-shader.ts'
import { AROUND_SCALE, deviceHeight, deviceWidth, writeLook, type LookInput } from './look.ts'
import type { Box } from './mapping.ts'
import { differs, made, makeTexture, type Picture, type Pictures } from './pictures.ts'
import { BLIT } from './shaders.ts'
import { fit, handOff, order, surfaceOf, type Pass, type Surface } from './surface.ts'
import { program, type Program } from './uniforms.ts'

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

/** A backdrop on the GPU; `version` counts its uploads. */
type Uploaded = { texture: WebGLTexture; fresh: boolean; version: number }

export class Renderer {
  readonly #surface: Surface
  readonly #gl: WebGL2RenderingContext
  /** The glass waiting for the end of the frame (open, flush): the first `#queued` of `#passes`; -1 outside a frame. */
  readonly #passes: Pass[] = []
  #queued = -1
  /** The canvases drawn into so far: a glass's first frame sends every uniform it has, changed or not. */
  #seen = new WeakSet<HTMLCanvasElement>()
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
    const found = surfaceOf(doc)
    return found === null ? null : new Renderer(found.surface, found.gl)
  }

  private constructor(surface: Surface, gl: WebGL2RenderingContext) {
    this.#surface = surface
    this.#gl = gl
    const { canvas } = surface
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
      const aw = Math.round(region.width * AROUND_SCALE)
      kept.around = this.#picture(
        kept.around,
        uploaded,
        region,
        aw,
        Math.round(region.height * AROUND_SCALE),
        AROUND_SCALE,
      )
      if (kept.back === null || kept.around === null) return 'failed'
      back = kept.back.texture
      around = kept.around.texture
    }
    if (this.#queued < 0) return this.#glassPass(target, job.look, back, around, width, height)
    // Within a frame (open): drawn at its end, with the frame's other glass, by size.
    let pass = this.#passes[this.#queued]
    if (pass === undefined) this.#passes.push((pass = { target, look: null, back, around, width, height }))
    pass.target = target
    pass.look = job.look
    pass.back = back
    pass.around = around
    pass.width = width
    pass.height = height
    this.#queued++
    return 'drawn'
  }

  /**
   * A frame begins (frames.ts): from here until `flush`, each glass's pictures are drawn as it
   * comes, and the glass itself waits to be drawn with the others, by size.
   */
  open(): void {
    this.#queued = 0
  }

  /** The frame's glass, drawn by size: the surface changes size once per size at most. */
  flush(): void {
    const count = Math.max(0, this.#queued)
    this.#queued = -1
    order(this.#passes, count, this.#surface)
    for (let i = 0; i < count; i++) {
      const pass = this.#passes[i]
      if (pass === undefined || pass.target === null || pass.look === null) continue
      if (!this.#lost) this.#glassPass(pass.target, pass.look, pass.back, pass.around, pass.width, pass.height)
      pass.target = null
      pass.look = null
    }
  }

  #glassPass(
    target: HTMLCanvasElement,
    look: LookInput,
    back: WebGLTexture | null,
    around: WebGLTexture | null,
    width: number,
    height: number,
  ): RenderResult {
    fit(this.#surface, width, height)
    this.#gl.bindVertexArray(this.#quad)
    const glass = this.#use(this.#glass!)
    if (!this.#seen.has(target)) glass.resend()
    this.#seen.add(target)
    writeLook(look, glass.put)
    if (back !== null) this.#bind(0, back)
    if (this.#blank !== null) this.#bind(1, this.#blank)
    if (around !== null) this.#bind(2, around)
    if (this.#blank !== null) this.#bind(3, this.#blank)
    this.#pass(null, width, height)
    return handOff(this.#surface, target, width, height)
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

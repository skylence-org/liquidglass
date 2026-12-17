/**
 * The WebGL2 renderer behind the webgl2 tier: one context for every glass and control (control.ts)
 * of a page (browsers keep about 16 per page, and the app may want its own), drawing each into its
 * own 2D canvas. Each backdrop is uploaded once, and again only when it changes. Per glass, the
 * parts of it under the glass and around it are drawn into pictures for the glass shader, each
 * drawn again only when what it shows changes (not for the glass's light alone). Everything is
 * drawn into one surface (surface.ts) and copied from there to its canvas.
 */

import { Controls } from './control.ts'
import { FRAGMENT } from './glass-shader.ts'
import { backSkipOf } from './card-look.ts'
import { FrostPass } from './frost.ts'
import { AROUND_SCALE, deviceHeight, deviceWidth, writeLook, type LookInput } from './look.ts'
import type { Box } from './mapping.ts'
import { differs, Kept, made, makeTexture, Sources, type Picture, type Pictures, type Uploaded } from './pictures.ts'
import { BLIT } from './shaders.ts'
import { fit, handOff, Queue, surfaceOf, type Surface } from './surface.ts'
import { program, type Program } from './uniforms.ts'

/** What a glass can refract: an image or a canvas on the page, or an ImageData (taken as a picture of the viewport). */
export type BackdropSource = HTMLImageElement | HTMLCanvasElement | ImageData

/** A part of the page to picture: where it lies in the backdrop (texture coordinates) and its size in CSS px. */
export type Region = { window: Box; visible: Box; width: number; height: number }

/** A glass's frame: what lies under its canvas, what surrounds it, its look (tinted: neither; a card: no surroundings). */
export type RenderJob = { back?: Region | undefined; around?: Region | undefined; look: LookInput; whole?: boolean }

/** 'failed': the GPU would not take the backdrop (larger than it can hold, out of memory). 'pending': half of a large backdrop is in. */
export type RenderResult = 'drawn' | 'tainted' | 'failed' | 'lost' | 'pending'

export class Renderer {
  readonly #surface: Surface
  readonly #gl: WebGL2RenderingContext
  readonly #queue = new Queue()
  /** The canvases drawn into so far: a glass's first frame sends every uniform it has, changed or not. */
  #seen = new WeakSet<HTMLCanvasElement>()
  #blit: Program | null = null
  #glass: Program | null = null
  #quad: WebGLVertexArrayObject | null = null
  #blank: WebGLTexture | null = null
  readonly #frost: FrostPass
  readonly controls: Controls
  /** The glass whose frost was last drawn in a pass of its own (FrostPass): its picture stays while there is one. */
  readonly #frosted = new Set<HTMLCanvasElement>()
  readonly #draw = (framebuffer: WebGLFramebuffer | null, width: number, height: number): void => {
    this.#pass(framebuffer, width, height)
  }
  readonly #kept: Kept
  #current: WebGLProgram | null = null
  readonly #sources: Sources
  #lost = false
  readonly #listeners = new Set<(lost: boolean) => void>()

  /** Null where the browser gives no WebGL2 context. On the clock of `win`, the glass's window. */
  static create(doc: Document, win: Window): Renderer | null {
    const found = surfaceOf(doc)
    return found === null ? null : new Renderer(found.surface, found.gl, doc, win)
  }

  private constructor(surface: Surface, gl: WebGL2RenderingContext, doc: Document, win: Window) {
    this.#surface = surface
    this.#gl = gl
    this.#sources = new Sources(gl, doc)
    this.#frost = new FrostPass(gl)
    this.#kept = new Kept(gl, win, this.#rest, this.#idle)
    surface.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.#lost = true
      for (const listener of this.#listeners) listener(true)
    })
    surface.addEventListener('webglcontextrestored', () => {
      this.#lost = false
      this.#setup()
      for (const listener of this.#listeners) listener(false)
    })
    this.#setup()
    this.controls = new Controls(gl, doc, surface, this.#kept)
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
    this.#sources.invalidate(source)
  }

  /** Draws one glass into its canvas: from the backdrop, or (tinted glass) from its look alone. */
  draw(target: HTMLCanvasElement, source: BackdropSource | null, job: RenderJob): RenderResult {
    if (this.#lost || this.#blit === null || this.#glass === null) return 'lost'
    const width = deviceWidth(job.look)
    const height = deviceHeight(job.look)
    this.#gl.bindVertexArray(this.#quad)
    // A glass this refuses is not kept: the sweep would draw it again, with blank pictures.
    const uploaded =
      source !== null && job.back !== undefined ? this.#sources.upload(target, source, job.whole === true) : null
    if (typeof uploaded === 'string') {
      if (uploaded !== 'pending') this.#kept.free(target)
      return uploaded
    }
    const kept = this.#kept.of(target, job.look)
    let back = this.#blank
    let around = this.#blank
    if (uploaded !== null && job.back !== undefined) {
      // Glass frosted all over reads its backdrop that many halvings smaller (BACK_SKIP).
      const skip = 2 ** backSkipOf(job.look)
      const [bw, bh] =
        skip === 1 ? [width, height] : [Math.max(2, Math.ceil(width / skip)), Math.max(2, Math.ceil(height / skip))]
      kept.back = this.#picture(kept.back, uploaded, job.back, bw, bh, job.look.dpr / skip)
      if (kept.back === null) {
        this.#kept.free(target)
        return 'failed'
      }
      back = kept.back.texture
      const { around: region } = job
      if (region !== undefined) {
        const aw = Math.round(region.width * AROUND_SCALE)
        kept.around = this.#picture(
          kept.around,
          uploaded,
          region,
          aw,
          Math.round(region.height * AROUND_SCALE),
          AROUND_SCALE,
        )
        if (kept.around === null) {
          this.#kept.free(target)
          return 'failed'
        }
        around = kept.around.texture
      }
    }
    if (!this.#queue.open) return this.#glassPass(target, job.look, back, around)
    // Within a frame (open): drawn at its end, with the frame's other glass (Queue).
    this.#queue.add(target, job.look, back, around)
    return 'drawn'
  }

  /** A frame begins (frames.ts): its glass is drawn at its end (Queue). */
  open(): void {
    this.#queue.begin()
  }

  /** The frame's glass, drawn one after another. */
  flush(): void {
    this.#queue.end(this.#drawQueued)
  }

  readonly #drawQueued = (
    target: HTMLCanvasElement,
    look: LookInput,
    back: WebGLTexture | null,
    around: WebGLTexture | null,
  ): void => {
    if (!this.#lost) this.#glassPass(target, look, back, around)
  }

  /** Every glass rests: the surface lets go of its drawing buffer, and grows again on the next draw; the frost's picture goes. */
  readonly #idle = (): void => {
    this.#surface.width = 1
    this.#surface.height = 1
    this.#frosted.clear()
    this.#frost.release()
  }

  /** A glass at rest (Kept) is drawn once more into a new drawing buffer: its canvas lets go of the ones it kept. */
  readonly #rest = (target: HTMLCanvasElement, look: LookInput, pictures: Pictures): void => {
    if (this.#lost || !target.isConnected) return
    target.width = 0
    this.#glassPass(target, look, pictures.back?.texture ?? this.#blank, pictures.around?.texture ?? this.#blank)
  }

  #glassPass(
    target: HTMLCanvasElement,
    look: LookInput,
    back: WebGLTexture | null,
    around: WebGLTexture | null,
  ): RenderResult {
    const width = deviceWidth(look)
    const height = deviceHeight(look)
    fit(this.#surface, width, height)
    this.#gl.bindVertexArray(this.#quad)
    const glass = this.#use(this.#glass!)
    if (!this.#seen.has(target)) glass.resend()
    this.#seen.add(target)
    writeLook(look, glass.put)
    if (back !== null) this.#bind(0, back)
    if (this.#blank !== null) this.#bind(1, this.#blank)
    if (around !== null) this.#bind(2, around)
    const frost = this.#blank === null ? null : this.#frost.draw(look, glass, width, height, this.#blank, this.#draw)
    if (frost !== null) {
      this.#bind(3, frost)
      this.#frosted.add(target)
    } else if (this.#frosted.delete(target) && this.#frosted.size === 0) this.#frost.release()
    this.#pass(null, width, height)
    return handOff(this.#surface, target, width, height)
  }

  /** The glass drawn into `target` is gone: its pictures go too, and it is not drawn at the end of this frame. */
  forget(target: HTMLCanvasElement): void {
    this.#queue.drop(target)
    this.#kept.free(target)
    this.#sources.forget(target)
    if (this.#frosted.delete(target) && this.#frosted.size === 0) this.#frost.release()
  }

  /** Gives the context back. The renderer is unusable afterwards. */
  dispose(): void {
    this.#listeners.clear()
    this.#kept.stop()
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  #setup(): void {
    const gl = this.#gl
    this.#blit = program(gl, BLIT)
    this.#glass = program(gl, FRAGMENT)
    // (The context's objects went with it: nothing to delete.)
    this.#kept.reset()
    this.#current = null
    this.#sources.reset()
    this.#frost.reset()
    this.#blank = makeTexture(gl, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    this.#quad = gl.createVertexArray()
    gl.bindVertexArray(this.#quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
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

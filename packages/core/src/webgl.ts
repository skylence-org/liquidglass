/**
 * The WebGL2 renderer behind the webgl2 tier: one context for every glass and control (control.ts)
 * of a page (browsers keep about 16 per page, and the app may want its own), drawing each into its
 * own 2D canvas. Each backdrop is uploaded once, and again only when it changes. Per glass, the
 * parts of it under the glass and around it are drawn into pictures for the glass shader, each
 * drawn again only when what it shows changes (not for the glass's light alone). Everything is
 * drawn into one surface (surface.ts) and copied from there to its canvas.
 */

import { Controls } from './control.ts'
import { withFace } from './face-shader.ts'
import { FRAGMENT } from './glass-shader.ts'
import { backSkipOf } from './card-look.ts'
import { FrostPass } from './frost.ts'
import { AROUND_SCALE, deviceHeight, deviceWidth, writeLook, type LookInput } from './look.ts'
import { PicturePass } from './picture-pass.ts'
import { Kept, makeTexture, Sources, type Pictures, type Uploaded } from './pictures.ts'
import type { BackdropSource, Region, RenderJob, RenderResult } from './render-job.ts'
import { inParts } from './shaders.ts'
import { Copies, putStep } from './slow-copy.ts'
import { handOff, Queue, surfaceOf, type Place, type Surface } from './surface.ts'
import { program, type Program } from './uniforms.ts'

export type { BackdropSource, Region, RenderJob, RenderResult } from './render-job.ts'

/** Where what is drawn of a lens goes on its canvas; undefined for glass drawn whole. */
function placeOf({ part }: LookInput): Place | undefined {
  if (part === undefined) return undefined
  const { canvas, drawn } = part
  return {
    width: canvas.width,
    height: canvas.height,
    x: drawn.x - canvas.x,
    y: canvas.y + canvas.height - drawn.y - drawn.height,
  }
}

export class Renderer {
  readonly #surface: Surface
  readonly #gl: WebGL2RenderingContext
  readonly #queue = new Queue()
  /** The program each canvas was last drawn with: a glass's first frame with one sends every uniform it has, changed or not. */
  #seen = new WeakMap<HTMLCanvasElement, Program>()
  /** The canvas each lens's front picture is read from: forgotten with the lens. */
  readonly #fronts = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
  #glass: Program | null = null
  /** The same for a slide's thumb, which has a face (face-shader.ts): made when one is first drawn, null where it does not link. */
  #faced: Program | null | undefined
  #quad: WebGLVertexArrayObject | null = null
  #blank: WebGLTexture | null = null
  readonly #frost: FrostPass
  readonly #pictures: PicturePass
  readonly controls: Controls
  readonly copies: Copies
  /** The glass whose frost was last drawn in a pass of its own (FrostPass): its picture stays while there is one. */
  readonly #frosted = new Set<HTMLCanvasElement>()
  readonly #draw = (framebuffer: WebGLFramebuffer | null, width: number, height: number): void => {
    this.#pass(framebuffer, width, height)
  }
  readonly #kept: Kept
  #current: WebGLProgram | null = null
  /** The glass drawn last was a part of its canvas (uPart). */
  #parted = false
  /** No lens has been drawn, nor what one is painted with made ready (warm). */
  cold = true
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
    this.#pictures = new PicturePass(gl, {
      use: (p) => this.#use(p),
      bind: (unit, texture) => {
        this.#bind(unit, texture)
      },
      pass: this.#draw,
    })
    this.#kept = new Kept(gl, win, this.#rest, this.#idle)
    this.copies = new Copies(win.performance)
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
    this.controls = new Controls(gl, doc, surface, this.#kept, this.copies)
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
    if (this.#lost || this.#glass === null) return 'lost'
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
    let back: WebGLTexture | null | undefined = this.#blank
    let around: WebGLTexture | null | undefined = this.#blank
    let front: WebGLTexture | null | undefined = this.#blank
    if (uploaded !== null && job.back !== undefined) {
      const { dpr } = job.look
      // Glass frosted all over reads its backdrop that many halvings smaller (BACK_SKIP).
      const skip = 2 ** backSkipOf(job.look)
      const [bw, bh] =
        skip === 1 ? [width, height] : [Math.max(2, Math.ceil(width / skip)), Math.max(2, Math.ceil(height / skip))]
      back = this.#take(kept, 'back', uploaded, job.back, [bw, bh], dpr / skip)
      const near = job.around
      if (near !== undefined) {
        const size: [number, number] = [Math.round(near.width * AROUND_SCALE), Math.round(near.height * AROUND_SCALE)]
        const from = this.#surroundings(target, uploaded, job.aroundSource)
        if (typeof from === 'string') return from
        around = this.#take(kept, 'around', from, near, size, AROUND_SCALE)
      }
      const lens = job.front
      if (lens !== undefined) {
        const painted = this.#sources.upload(lens.source, lens.source, true)
        if (typeof painted === 'string') return painted === 'pending' ? painted : 'failed'
        this.#fronts.set(target, lens.source)
        front = this.#take(kept, 'front', painted, lens.region, [width, height], dpr)
      }
      if (back === undefined || around === undefined || front === undefined) {
        this.#kept.free(target)
        return 'failed'
      }
    }
    if (!this.#queue.open) return this.#glassPass(target, job.look, back, around, front)
    // Within a frame (open): drawn at its end, with the frame's other glass (Queue).
    this.#queue.add(target, job.look, back, around, front)
    return 'drawn'
  }

  /** What the surroundings are taken from: the backdrop, or (a slide's mirror) a picture of the page around it, painted by itself. */
  #surroundings(
    target: HTMLCanvasElement,
    backdrop: Uploaded,
    own: HTMLCanvasElement | undefined,
  ): Uploaded | 'pending' | 'failed' {
    if (own === undefined) return backdrop
    const painted = this.#sources.upload(own, own, true)
    if (typeof painted === 'string') return painted === 'pending' ? painted : 'failed'
    this.#fronts.set(target, own)
    return painted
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
    front: WebGLTexture | null,
  ): void => {
    if (!this.#lost) this.#glassPass(target, look, back, around, front)
  }

  /** Every glass rests: the surface lets go of its drawing buffer, and grows again on the next draw; the frost's picture goes. */
  readonly #idle = (): void => {
    this.#surface.width = 1
    this.#surface.height = 1
    this.copies.idle()
    this.#frosted.clear()
    this.#frost.release()
  }

  /** A glass at rest (Kept) is drawn once more into a new drawing buffer: its canvas lets go of the ones it kept. */
  readonly #rest = (target: HTMLCanvasElement, look: LookInput, pictures: Pictures): void => {
    if (this.#lost || !target.isConnected) return
    target.width = 0
    const { back, around, front } = pictures
    this.copies.rest(target, () => {
      this.#glassPass(
        target,
        look,
        back?.texture ?? this.#blank,
        around?.texture ?? this.#blank,
        front?.texture ?? this.#blank,
      )
    })
  }

  #glassPass(
    target: HTMLCanvasElement,
    full: LookInput,
    back: WebGLTexture | null,
    around: WebGLTexture | null,
    front: WebGLTexture | null,
  ): RenderResult {
    const look = this.copies.of(target, full)
    // (At a lower resolution the canvas is drawn whole: what is drawn of it does not start on a whole pixel there.)
    const part = look === full ? full.part?.drawn : full.part?.canvas
    const step = look.dpr / full.dpr
    const width = part === undefined ? deviceWidth(look) : Math.round(part.width * step)
    const height = part === undefined ? deviceHeight(look) : Math.round(part.height * step)
    this.copies.fit(this.#surface, width, height)
    this.#gl.bindVertexArray(this.#quad)
    const glass = this.#use(this.#programOf(look))
    if (this.#seen.get(target) !== glass) glass.resend()
    this.#seen.set(target, glass)
    writeLook(look, glass.put)
    putStep(full, look, glass.put)
    // (A thumb is never a part of its canvas, and leaves what the other program was given.)
    if (glass === this.#glass) {
      if (part !== undefined || this.#parted) glass.put('uPart', (part?.x ?? 0) * step, (part?.y ?? 0) * step, 0, 0)
      this.#parted = part !== undefined
      if (this.#parted) this.cold = false
    }
    if (back !== null) this.#bind(0, back)
    const covered = front ?? this.#blank
    if (covered !== null) this.#bind(1, covered)
    if (around !== null) this.#bind(2, around)
    const frost = this.#blank === null ? null : this.#frost.draw(look, glass, width, height, this.#blank, this.#draw)
    if (frost !== null) {
      this.#bind(3, frost)
      this.#frosted.add(target)
    } else if (this.#frosted.delete(target) && this.#frosted.size === 0) this.#frost.release()
    this.#pass(null, width, height)
    const place = look === full ? placeOf(full) : undefined
    return this.copies.handOff(this.#surface, target, width, height, look === full, place)
  }

  /**
   * What draws this look. A slide's thumb keeps the one with a face while it shows none too: the other, first used as the
   * thumb is pressed, would be compiled there and then. (Where no face can be drawn, the lens's own glass is there, as clear.)
   */
  #programOf(look: LookInput): Program {
    if (look.slide === undefined) return this.#glass!
    if (this.#faced === undefined) this.#faced = program(this.#gl, inParts(withFace(FRAGMENT)))
    return this.#faced ?? this.#glass!
  }

  /**
   * The first use of a 2D canvas has the browser make what it paints with (in Chromium, the GPU's pipelines: some 100 ms in
   * all, once, the first time on a machine), and the frame that asks for it waits. So the first lens of a page has its
   * `pictures` painted while the page is idle, and sent and copied here as a lens is: nothing of it is shown or kept, and
   * nothing waits for it. (The renderer's own programs are made with it, #setup.)
   */
  warm(pictures: readonly [HTMLCanvasElement, HTMLCanvasElement]): void {
    const gl = this.#gl
    if (this.#lost) return
    this.cold = false
    const [{ ownerDocument, width, height }] = pictures
    const copy = ownerDocument.createElement('canvas')
    this.copies.fit(this.#surface, 1, 1)
    handOff(this.#surface, copy, 1, 1, { width, height, x: 0, y: 0 })
    const texture = makeTexture(gl, false)
    // What a canvas was told to draw is drawn once something reads it.
    for (const picture of [...pictures, copy])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    gl.deleteTexture(texture)
  }

  /** The glass drawn into `target` is gone: its pictures go too, and it is not drawn at the end of this frame. */
  forget(target: HTMLCanvasElement): void {
    this.copies.wake(target)
    this.#queue.drop(target)
    this.#kept.free(target)
    this.#sources.forget(target)
    const front = this.#fronts.get(target)
    if (front !== undefined) this.#sources.forget(front)
    this.#fronts.delete(target)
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
    this.#pictures.reset()
    this.#glass = program(gl, inParts(FRAGMENT))
    this.#faced = undefined
    this.#parted = false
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

  /** The picture of `region` that `kept` keeps under `key`: its texture, or undefined where the GPU makes none. */
  #take(
    kept: Pictures,
    key: keyof Pictures,
    source: Uploaded,
    region: Region,
    [width, height]: [number, number],
    scale: number,
  ): WebGLTexture | undefined {
    const picture = this.#pictures.take(kept[key], source, region, width, height, scale)
    kept[key] = picture
    return picture?.texture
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

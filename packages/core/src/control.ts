/**
 * The controls of the webgl2 tier's renderer (webgl.ts): Liquid Glass UI's controls (a switch),
 * each painting its own layer with Canvas2D and drawn by their lens shader (control-pass.ts) into
 * the renderer's surface, then copied to the control's canvas as glass is.
 */

import type { Box } from './mapping.ts'
import { makeTexture, type Kept, type Own } from './pictures.ts'
import type { Copies } from './slow-copy.ts'
import type { Surface } from './surface.ts'
import { ControlPass } from './control-pass.ts'
import type { LensBlock } from './switch-look.ts'
import type { RenderResult } from './webgl.ts'

/**
 * One control's frame (a switch): its canvas in device px (`dpr` per CSS px), what paints its
 * layer in CSS px, whether what the layer shows has changed (`repaint`) and where (`part`, in CSS px;
 * undefined: anywhere), and its block.
 */
export type ControlJob = {
  width: number
  height: number
  dpr: number
  repaint: boolean
  part?: Box | undefined
  paint(ctx: CanvasRenderingContext2D): void
  block: LensBlock
}

/** A control's layer: the canvas it (or the part of it that changed) is painted into, its texture (null: given back at rest) and that one's size, its last frame. */
type Layer = { canvas: HTMLCanvasElement; texture: WebGLTexture | null; size: string; job: ControlJob; own: Own }

/** The canvas a part is painted into is a multiple of this wide (device px): a part a little wider than the last does not give it a new buffer. */
const STEP = 32

/** The device px of a layer that `part` of it touches. */
function touched({ x, y, width, height }: Box, job: ControlJob): Box {
  const top = Math.max(0, Math.floor(y * job.dpr))
  const wide = Math.min(job.width, Math.ceil((width * job.dpr + 1) / STEP) * STEP)
  return {
    x: Math.min(job.width - wide, Math.max(0, Math.floor(x * job.dpr))),
    y: top,
    width: wide,
    height: Math.min(job.height, Math.ceil((y + height) * job.dpr)) - top,
  }
}

/**
 * The controls of a renderer (webgl.ts), in its context and surface: their program, made when the
 * first one draws, and each one's layer. A control rests as glass does (pictures.ts, Kept): its
 * canvas is given a new drawing buffer and drawn once more, then its layer and texture go, made
 * again by its next draw. The renderer's program in use is put back after each draw.
 */
export class Controls {
  readonly #gl: WebGL2RenderingContext
  readonly #doc: Document
  readonly #surface: Surface
  readonly #kept: Kept
  readonly #copies: Copies
  /** The program: undefined until the first control draws, null where it does not link (not tried again). */
  #pass: ControlPass | null | undefined = undefined
  /** An empty texture: the foreground, which no switch paints. */
  #blank: WebGLTexture | null = null
  #layers = new WeakMap<HTMLCanvasElement, Layer>()
  #lost = false

  constructor(gl: WebGL2RenderingContext, doc: Document, surface: Surface, kept: Kept, copies: Copies) {
    this.#gl = gl
    this.#doc = doc
    this.#surface = surface
    this.#kept = kept
    this.#copies = copies
    // (Heard after the renderer, which sets the context up again first.)
    surface.addEventListener('webglcontextlost', () => {
      this.#lost = true
    })
    surface.addEventListener('webglcontextrestored', () => {
      this.#lost = false
      this.#pass = undefined
      this.#blank = null
      this.#layers = new WeakMap()
    })
  }

  /** Draws a control into its canvas: its layer painted and uploaded first if it shows something new or was given back. */
  draw(target: HTMLCanvasElement, job: ControlJob): RenderResult {
    if (this.#lost) return 'lost'
    let layer = this.#layers.get(target)
    if (layer === undefined) {
      layer = this.#layer(target, job)
      this.#layers.set(target, layer)
    }
    layer.job = job
    this.#kept.hold(target, layer.own)
    return this.#draw(target, layer, job.repaint)
  }

  #layer(target: HTMLCanvasElement, job: ControlJob): Layer {
    const layer: Layer = {
      canvas: this.#doc.createElement('canvas'),
      texture: null,
      size: '',
      job,
      own: {
        // At rest: a new drawing buffer for the canvas, drawn into once.
        redraw: () => {
          if (this.#lost || !target.isConnected) return
          target.width = 0
          this.#draw(target, layer, false)
        },
        // Rested: the layer's buffer and its texture go.
        free: () => {
          if (layer.texture !== null) this.#gl.deleteTexture(layer.texture)
          layer.texture = null
          layer.canvas.width = 0
          layer.canvas.height = 0
        },
      },
    }
    return layer
  }

  #draw(target: HTMLCanvasElement, layer: Layer, repaint: boolean): RenderResult {
    const gl = this.#gl
    const before: unknown = gl.getParameter(gl.CURRENT_PROGRAM)
    const result = this.#drawn(target, layer, repaint)
    gl.useProgram(before instanceof WebGLProgram ? before : null)
    return result
  }

  #drawn(target: HTMLCanvasElement, layer: Layer, repaint: boolean): RenderResult {
    const gl = this.#gl
    if (this.#pass === undefined) this.#pass = ControlPass.create(gl)
    this.#blank ??= blank(gl)
    const pass = this.#pass
    const { job, canvas } = layer
    const { width, height } = job
    if (layer.texture === null || repaint) {
      const size = `${width}x${height}`
      const part =
        layer.texture === null || layer.size !== size || job.part === undefined ? null : touched(job.part, job)
      const box = part ?? { x: 0, y: 0, width, height }
      if (canvas.width !== box.width) canvas.width = box.width
      if (canvas.height !== box.height) canvas.height = box.height
      const ctx = canvas.getContext('2d')
      layer.texture ??= makeTexture(gl, true)
      if (pass === null || ctx === null || layer.texture === null) return 'failed'
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, box.width, box.height)
      ctx.setTransform(job.dpr, 0, 0, job.dpr, -box.x, -box.y)
      job.paint(ctx)
      pass.upload(layer.texture, canvas, part && { x: part.x, y: height - part.y - part.height })
      layer.size = size
    }
    if (pass === null || this.#blank === null) return 'failed'
    this.#copies.fit(this.#surface, width, height)
    gl.useProgram(pass.program)
    pass.draw(job.block, layer.texture, this.#blank, width, height)
    return this.#copies.handOff(this.#surface, target, width, height)
  }
}

function blank(gl: WebGL2RenderingContext): WebGLTexture | null {
  const texture = makeTexture(gl, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  return texture
}

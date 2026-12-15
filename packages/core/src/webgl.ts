/**
 * The WebGL2 renderer behind the webgl2 tier: one context for every glass of a page (browsers keep
 * about 16 per page, and the app may want its own), drawing each glass into the glass's own 2D
 * canvas. Per glass it reads the backdrop behind the glass, bends it at the rim with the same
 * displacement map as the svg tier, blurs it and saturates it, the way the CSS material does.
 */

import type { Box } from './mapping.ts'
import { BLUR, SAMPLE, VERTEX } from './shaders.ts'

/** What a glass can refract: an image, a canvas or a video on the page. */
export type BackdropSource = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement

/** One glass's frame. Sizes are in CSS pixels; `window` and `visible` in texture coordinates. */
export type RenderJob = {
  window: Box
  visible: Box
  glass: { width: number; height: number }
  dpr: number
  refraction: number
  blur: number
  saturate: number
}

/** A glass's own textures: its backdrop, and its displacement map. */
export type GlassTextures = { backdrop: WebGLTexture; map: WebGLTexture }

export type RenderResult = 'drawn' | 'tainted' | 'lost'

type Program = { program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation | null> }

export class Renderer {
  readonly canvas: HTMLCanvasElement
  #gl: WebGL2RenderingContext
  #sample: Program | null = null
  #blur: Program | null = null
  #quad: WebGLVertexArrayObject | null = null
  #targets: [Target, Target] | null = null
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

  textures(): GlassTextures | null {
    const gl = this.#gl
    const backdrop = gl.createTexture()
    const map = gl.createTexture()
    if (backdrop === null || map === null) return null
    for (const texture of [backdrop, map]) {
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }
    return { backdrop, map }
  }

  free(textures: GlassTextures): void {
    this.#gl.deleteTexture(textures.backdrop)
    this.#gl.deleteTexture(textures.map)
  }

  /** Uploads the backdrop's current pixels. 'tainted' when the browser refuses them (another origin without CORS). */
  upload(textures: GlassTextures, source: BackdropSource): RenderResult {
    if (this.#lost) return 'lost'
    const gl = this.#gl
    gl.bindTexture(gl.TEXTURE_2D, textures.backdrop)
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    } catch {
      return 'tainted'
    }
    return 'drawn'
  }

  uploadMap(textures: GlassTextures, pixels: Uint8ClampedArray, width: number, height: number): void {
    const gl = this.#gl
    gl.bindTexture(gl.TEXTURE_2D, textures.map)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer))
  }

  /** Draws one glass into its canvas. */
  draw(target: HTMLCanvasElement, textures: GlassTextures, job: RenderJob): RenderResult {
    if (this.#lost || this.#sample === null || this.#blur === null) return 'lost'
    const width = Math.max(1, Math.round(job.glass.width * job.dpr))
    const height = Math.max(1, Math.round(job.glass.height * job.dpr))
    const sigma = job.blur * job.dpr
    const pad = Math.ceil(sigma * 3)
    const padded = [width + 2 * pad, height + 2 * pad] as const
    const targets = this.#ensureTargets(padded[0], padded[1])
    if (targets === null) return 'lost'
    this.#gl.bindVertexArray(this.#quad)
    this.#sampleInto(targets[0], this.#sample, textures, job, pad, padded)
    const blur = { source: 0, sourceSize: padded, sigma, pad, saturation: job.saturate }
    this.#use(this.#blur, { ...blur, outputSize: padded, last: 0 })
    this.#bind(0, targets[0].texture)
    this.#pass(targets[1].framebuffer, padded[0], padded[1])
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
    this.#use(this.#blur, { ...blur, outputSize: [width, height], last: 1 })
    this.#bind(0, targets[1].texture)
    this.#pass(null, width, height)
    return this.#copyTo(target, width, height)
  }

  #sampleInto(
    target: Target,
    p: Program,
    textures: GlassTextures,
    job: RenderJob,
    pad: number,
    padded: readonly [number, number],
  ): void {
    this.#use(p, {
      backdrop: 0,
      displacement: 1,
      pad,
      dpr: job.dpr,
      glassSize: [job.glass.width, job.glass.height],
      window: [job.window.x, job.window.y, job.window.width, job.window.height],
      visible: [job.visible.x, job.visible.y, job.visible.width, job.visible.height],
      refraction: job.refraction,
    })
    this.#bind(0, textures.backdrop)
    this.#bind(1, textures.map)
    this.#pass(target.framebuffer, padded[0], padded[1])
  }

  #copyTo(target: HTMLCanvasElement, width: number, height: number): RenderResult {
    if (target.width !== width || target.height !== height) {
      target.width = width
      target.height = height
    }
    const ctx = target.getContext('2d')
    if (ctx === null) return 'lost'
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(this.canvas, 0, 0)
    return 'drawn'
  }

  #bind(unit: number, texture: WebGLTexture): void {
    this.#gl.activeTexture(this.#gl.TEXTURE0 + unit)
    this.#gl.bindTexture(this.#gl.TEXTURE_2D, texture)
  }

  /** Gives the context back. The renderer is unusable afterwards. */
  dispose(): void {
    this.#listeners.clear()
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  #setup(): void {
    const gl = this.#gl
    this.#sample = program(gl, SAMPLE)
    this.#blur = program(gl, BLUR)
    this.#targets = null
    this.#quad = gl.createVertexArray()
    gl.bindVertexArray(this.#quad)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  }

  #ensureTargets(width: number, height: number): [Target, Target] | null {
    const gl = this.#gl
    if (this.#targets === null) {
      const first = makeTarget(gl)
      const second = makeTarget(gl)
      if (first === null || second === null) return null
      this.#targets = [first, second]
    }
    for (const t of this.#targets) {
      gl.bindTexture(gl.TEXTURE_2D, t.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.framebuffer)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.texture, 0)
    }
    return this.#targets
  }

  #use(p: Program, values: Record<string, number | readonly number[]>): void {
    const gl = this.#gl
    gl.useProgram(p.program)
    for (const [name, value] of Object.entries(values)) {
      if (!p.uniforms.has(name)) p.uniforms.set(name, gl.getUniformLocation(p.program, name))
      const location = p.uniforms.get(name) ?? null
      if (typeof value === 'number') {
        if (name === 'backdrop' || name === 'displacement' || name === 'source') gl.uniform1i(location, value)
        else gl.uniform1f(location, value)
      } else if (value.length === 2) gl.uniform2f(location, value[0] ?? 0, value[1] ?? 0)
      else gl.uniform4f(location, value[0] ?? 0, value[1] ?? 0, value[2] ?? 0, value[3] ?? 0)
    }
  }

  #pass(framebuffer: WebGLFramebuffer | null, width: number, height: number): void {
    const gl = this.#gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.viewport(0, 0, width, height)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

type Target = { texture: WebGLTexture; framebuffer: WebGLFramebuffer }

function makeTarget(gl: WebGL2RenderingContext): Target | null {
  const texture = gl.createTexture()
  const framebuffer = gl.createFramebuffer()
  return texture === null || framebuffer === null ? null : { texture, framebuffer }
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
  gl.bindAttribLocation(p, 0, 'position')
  gl.linkProgram(p)
  if (gl.getProgramParameter(p, gl.LINK_STATUS) !== true) return null
  return { program: p, uniforms: new Map() }
}

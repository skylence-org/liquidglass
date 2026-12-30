/*!
 * Ported from Liquid Glass UI's glass-sweep.ts (github.com/bilalgursen/liquid-glass, ce60ac1): the turn of
 * a page behind a wave, after glimm (glimm.dev, Noman Ijaz) and Distortion Waves (Jakub Antalik). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * The band crosses the screen (glimm's, glimm.dev, MIT): a Gaussian crest coloured by a cosine palette,
 * with a wake and a faint halo, drawn by a WebGL context of its own (made as a sweep begins, given back
 * as it ends, like the wave's), over the page, while the page leans in (lean.ts) and is struck and turned
 * inside a view transition whose old picture is cut to what is still ahead of the band. It plays where
 * there is no WebGL2 for the wave, and for a turn drawn as glimm's own, a theme switch.
 */

import { clamp, GATHER } from './lean-math.ts'
import type { PageLean } from './lean.ts'
import {
  bringBack,
  bringCss,
  FREEZE,
  PATIENCE,
  handOn,
  ignore,
  INPUT,
  Pressed,
  rename,
  state,
  newSweep,
  unname,
  SKIPPED,
  BAND,
  FLAG,
  KEPT,
} from './sweep-dom.ts'
import { ease, FROM, land, rgb, wait } from './sweep-numbers.ts'
import { FRAGMENT, VERTEX } from './sweep-shader.ts'
import { drive, leanAround, sinking, softened, type Sunk, type TurnArgs } from './sweep-turn.ts'

type Uniforms = Record<string, WebGLUniformLocation | null>

/** The band's own context, canvas and program. */
export type Band = { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; at: Uniforms; hue: number; born: number }

const NAMES = [
  'uRes',
  'uTime',
  'uProgress',
  'uAlpha',
  'uTight',
  'uTravel',
  'uHue',
  'uBrightness',
  'uSwell',
  'uCurve',
  'uCenter',
  'uFrom',
  'uOrigin',
  'uEdge',
  'uWake',
  'uLine',
  'uDots',
  'uDpr',
  'uLinger',
  'uUnder',
  'uUnderR',
  'uUnderA',
  'uDusk',
  'uTones',
  'uStops',
  'uC0',
  'uC1',
  'uC2',
  'uC3',
  'uPalA',
  'uPalB',
  'uPalC',
  'uPalD',
]

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (shader === null) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return shader
}

/** The band's context, canvas and program, made as a sweep begins; null where there is no WebGL. */
export function openBand(doc: Document): Band | null {
  const canvas = doc.createElement('canvas')
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    depth: false,
    stencil: false,
  })
  if (gl === null) return null
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT)
  const program = gl.createProgram()
  if (vs === null || fs === null) return null
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  const linked: unknown = gl.getProgramParameter(program, gl.LINK_STATUS)
  if (linked !== true) {
    console.warn('[sweep] the band shader failed to compile', gl.getShaderInfoLog(fs))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const attr = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(attr)
  gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0)
  const at: Uniforms = {}
  for (const name of NAMES) at[name] = gl.getUniformLocation(program, name)
  // Over the whole screen and over everything; it takes no press, and no glass pictures it.
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute(SKIPPED, '')
  canvas.setAttribute(BAND, '')
  canvas.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0'
  bringCss(doc)
  return { canvas, gl, at, hue: Math.random() * 0.4, born: performance.now() }
}

/** The band's context is given back (lost on purpose, so that none is left behind), its canvas taken out. */
function closeBand(band: Band): void {
  band.gl.getExtension('WEBGL_lose_context')?.loseContext()
  band.canvas.remove()
}

/**
 * A veil for the old page: clear behind the band's crest, whole ahead of it, and running from one to
 * the other over `zone` either side of the crest, along the band's own curve (its ends trail its middle by
 * `lag`). It is a picture, laid over a layer of the view transition as its mask and moved with the band: a
 * mask can be soft, which a clip cannot. `length` is how long it is along the travel and `crest` where the
 * middle of the band's crest is in it (CSS px); it is as wide as the screen. Drawn small, and stretched:
 * nothing in it is sharp. Null where it cannot be made.
 */
function veilOf(zone: number, along: number, lag: number, center: number, sideways: boolean, far: boolean) {
  /** CSS px to one of its own, along the travel, and how many it has across. */
  const coarse = 4
  const across = 96
  const crest = lag + zone
  // (Past the ramp it is whole for a screen and a half: wherever the band is, it reaches the far side.)
  const rows = Math.ceil((crest + zone + 1.5 * along) / coarse)
  const length = rows * coarse
  const canvas = document.createElement('canvas')
  canvas.width = sideways ? rows : across
  canvas.height = sideways ? across : rows
  const ctx = canvas.getContext('2d')
  if (ctx === null) return null
  const picture = ctx.createImageData(canvas.width, canvas.height)
  for (let i = 0; i < across; i++) {
    const cc = clamp(((i + 0.5) / across - center) / 0.5, -1, 1)
    const front = crest - lag * cc * cc
    for (let j = 0; j < rows; j++) {
      const t = clamp(((j + 0.5) * coarse - front + zone) / (2 * zone))
      const row = far ? rows - 1 - j : j
      picture.data[(sideways ? i * canvas.width + row : row * canvas.width + i) * 4 + 3] = Math.round(
        255 * t * t * (3 - 2 * t),
      )
    }
  }
  ctx.putImageData(picture, 0, 0)
  const url = canvas.toDataURL('image/png')
  // Read once now, so that it is there when the transition asks for it (a mask that has not been read yet hides its layer).
  const read = new Image()
  read.src = url
  read.decode().catch(ignore)
  return { url, length, crest, read }
}

type Veil = NonNullable<ReturnType<typeof veilOf>>
type Phase = 'waiting' | 'snap' | 'turn' | 'run'
type Now = { gather: number; haze: number; progress: number; strength: number }

export class BandTurn {
  readonly #a: TurnArgs
  readonly #b: Band
  readonly #pressed: Pressed
  readonly #root = document.documentElement
  readonly #W = innerWidth
  readonly #H = innerHeight
  readonly #ring: boolean
  readonly #sideways: boolean
  readonly #far: boolean
  readonly #waked: boolean
  readonly #travel: { start: number; end: number }
  readonly #center: number
  readonly #along: number
  readonly #veil: Veil | null
  readonly #gone: number
  readonly #over: DOMRect | null
  readonly #passed: [number, number]
  /** The page goes all the way in while it waits (hold is no less than strike): the ring softens and the band comes up with the lean itself. */
  readonly #whole: boolean
  readonly #began = performance.now()
  readonly #unnamed = new Set<Element>()
  readonly #offs: (() => void)[] = []
  #lean: PageLean | null
  readonly #sunk: Sunk | null
  /** How far in a slide has the page already (pullPage), and how soft: 0 without one. */
  readonly #leanFrom: number
  #hazeFrom: number
  #phase: Phase = 'waiting'
  #readyAt = 0
  #snapFrom = 0
  #runAt = 0
  #rampFrom = 1
  #breakFrom = 1
  #now: Now
  #transition: ViewTransition | null = null
  #clips: Animation[] = []
  #stop: (() => void) | null = null
  /** The sweep's transition was skipped: `change` started one of its own, or the browser gave none. */
  #skipped = false
  #ended = false
  /** `change` has been called (inside the transition, or, for a turn that ended first, by `end` once its work settled), and must not be again. */
  #called = false
  /** Which sweep this is: a newer one, on the screen or played since, supersedes what an ended turn still has to do. */
  readonly #generation = newSweep()
  /** The work failed: the page is let go as it is, and nothing turns it. */
  #failed = false

  constructor(args: TurnArgs, band: Band) {
    this.#a = args
    this.#b = band
    const { point, keep, under, span, above, S, from, colors, held } = args
    const { gl, canvas, at } = band
    const [W, H] = [this.#W, this.#H]
    this.#pressed = new Pressed(keep)
    const dpr = Math.min(2, devicePixelRatio || 1)
    this.#lean = held?.lean ?? leanAround(point, span, keep, above)
    this.#leanFrom = held?.gather ?? 0
    this.#hazeFrom = held?.haze ?? 0
    this.#sunk = sinking(keep, point, S.sink, this.#leanFrom)
    this.#ring = from === 'center'
    this.#sideways = from === 'left' || from === 'right'
    this.#far = from === 'bottom' || from === 'right'
    // How long the band is still seen behind its crest: until its edge is under a hundredth. With a wake it goes on until the colour on the last edge has gone.
    this.#waked = S.wake > 0 && colors !== null
    const linger = Math.max(0.2, S.linger)
    const tail = this.#waked ? linger : Math.max(0.2, Math.sqrt(4.6 / S.tight))
    // The farthest corner of the screen from the point, in screen heights.
    const reach = Math.hypot(Math.max(point.x, W - point.x), Math.max(point.y, H - point.y)) / H
    // The crest's travel: a band starts off the screen and goes on past the other side, its trailing ends with it; a ring opens from nothing and goes on past the farthest corner.
    this.#travel = this.#ring ? { start: 0, end: reach + tail } : { start: -0.2, end: 1 + tail + S.curve }
    this.#center = clamp(this.#sideways ? point.y / H : point.x / W)
    // The old page runs into the new one under the band (soft): this far either side of the crest, in CSS px (a band from a side only; a ring cuts).
    this.#along = this.#sideways ? W : H
    const zone = this.#ring ? 0 : (Math.max(0, S.soft) * 0.5 * this.#along) / Math.sqrt(S.tight)
    this.#veil =
      zone > 0 ? veilOf(zone, this.#along, S.curve * this.#along, this.#center, this.#sideways, this.#far) : null
    // The band's front has left the screen from here on: nothing of the old page is left.
    this.#gone =
      ((this.#ring ? reach : 1 + S.curve + zone / this.#along) - this.#travel.start) /
      (this.#travel.end - this.#travel.start)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    // As large as the window, scrollbars included: a band squeezed into less would stand a few pixels off everything measured on the page.
    canvas.style.width = `${W}px`
    canvas.style.height = `${H}px`
    gl.viewport(0, 0, canvas.width, canvas.height)
    const u = (name: string): WebGLUniformLocation | null => at[name] ?? null
    gl.uniform2f(u('uRes'), canvas.width, canvas.height)
    gl.uniform1f(u('uTight'), S.tight)
    gl.uniform2f(u('uTravel'), this.#travel.start, this.#travel.end)
    gl.uniform1f(u('uHue'), band.hue)
    gl.uniform1f(u('uBrightness'), this.#root.dataset['theme'] === 'dark' ? S.dim : S.brightness)
    gl.uniform1f(u('uSwell'), S.swell)
    gl.uniform1f(u('uCurve'), S.curve)
    gl.uniform1f(u('uCenter'), this.#center)
    gl.uniform1f(u('uFrom'), FROM.indexOf(from))
    gl.uniform2f(u('uOrigin'), point.x * dpr, point.y * dpr)
    gl.uniform1f(u('uEdge'), S.edge * dpr)
    gl.uniform1f(u('uTones'), S.tones)
    gl.uniform1f(u('uWake'), S.wake * dpr)
    gl.uniform1f(u('uLine'), Math.max(0.5, S.line) * dpr)
    gl.uniform1f(u('uDots'), S.dots)
    gl.uniform1f(u('uDpr'), dpr)
    gl.uniform1f(u('uLinger'), linger)
    // A ring comes out from under what was pressed. That one is kept clear of the band until the ring's front is well past it: from passed[0] to passed[1] of the travel, it goes.
    this.#over = this.#ring && under !== null && under !== undefined ? under.getBoundingClientRect() : null
    gl.uniform4f(u('uUnder'), 0, 0, 0, 0)
    if (this.#over !== null) this.#clear()
    const over = this.#over
    const farthest =
      over === null
        ? 0
        : Math.max(
            Math.hypot(over.left - point.x, over.top - point.y),
            Math.hypot(over.right - point.x, over.top - point.y),
            Math.hypot(over.left - point.x, over.bottom - point.y),
            Math.hypot(over.right - point.x, over.bottom - point.y),
          )
    const first = (farthest + 24) / (this.#travel.end * H)
    this.#passed = [clamp(first, 0, 0.98), clamp(first + 0.3 / this.#travel.end, 0, 0.98)]
    gl.uniform1f(u('uStops'), colors === null ? 0 : 1)
    if (colors !== null)
      for (let i = 0; i < 4; i++) gl.uniform3f(u(`uC${i}`), ...rgb(colors[i % colors.length] ?? '#000'))
    const { a, b, c, d } = S.palette
    gl.uniform3f(u('uPalA'), ...a)
    gl.uniform3f(u('uPalB'), ...b)
    gl.uniform3f(u('uPalC'), ...c)
    gl.uniform3f(u('uPalD'), ...d)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    document.body.append(canvas)
    this.#whole = S.hold >= S.strike
    this.#offs.push(this.#listen(document, 'visibilitychange', this.#hidden))
    this.#now = { gather: this.#leanFrom, haze: this.#hazeFrom, progress: 0, strength: 0 }
    // (The page is given the time it takes to lean in, however soon the work is done.)
    Promise.all([args.work, wait(S.gather)])
      .then(() => (S.beat > 0 ? wait(S.beat) : undefined))
      .then(
        () => {
          this.#readyAt = performance.now()
          this.#snapFrom = this.#now.gather
          this.#phase = 'snap'
        },
        // The work failed: the page is let go and nothing turns.
        () => {
          this.#failed = true
          this.end()
        },
      )
    this.#stop = drive(args.core, this.#tick)
  }

  readonly end = (): void => {
    if (this.#ended) return
    this.#ended = true
    // A turn that ends before it has turned the page turns it all the same (the caller was told it would): once its work has settled, outside a transition.
    if (!this.#called && !this.#failed) this.#afterWork()
    this.#stop?.()
    for (const off of this.#offs) off()
    this.#lean?.end()
    this.#lean = null
    this.#sunk?.end()
    this.#transition?.skipTransition()
    closeBand(this.#b)
    this.#pressed.giveBack()
    // A transition that is still ending hands the page back in `settle`.
    if (this.#transition === null) state.playing = false
  }

  readonly #hidden = (): void => {
    if (document.hidden) this.end()
  }

  /** Turns the page, once. */
  #apply(): Promise<unknown> {
    this.#called = true
    return Promise.resolve().then(this.#a.change)
  }

  /** The page turns once the work is done, not before it, and not at all when the work fails (or never ends). */
  #afterWork(): void {
    Promise.resolve(this.#a.work).then(() => {
      // (A later sweep has turned the page since: this one's turn is an older page's, and does not land over it.)
      if (!this.#called && this.#generation === state.generation) this.#apply().catch(ignore)
    }, ignore)
  }

  #listen(target: EventTarget, type: string, handler: (event: Event) => void): () => void {
    target.addEventListener(type, handler)
    return () => {
      target.removeEventListener(type, handler)
    }
  }

  /** Where what a ring comes out from under is now: the page that comes may have it at another size. Gone, it is kept clear where it was. */
  #clear(): void {
    const { under } = this.#a
    const { gl, at } = this.#b
    const box = under?.isConnected === true ? under.getBoundingClientRect() : null
    if (under === null || under === undefined || box === null || box.width <= 0) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const corner = Math.min(
      box.width / 2,
      box.height / 2,
      this.#a.core.parseRadius(getComputedStyle(under).borderTopLeftRadius, box.width, box.height),
    )
    gl.uniform4f(
      at['uUnder'] ?? null,
      (box.left + box.width / 2) * dpr,
      (box.top + box.height / 2) * dpr,
      (box.width / 2) * dpr,
      (box.height / 2) * dpr,
    )
    gl.uniform1f(at['uUnderR'] ?? null, corner * dpr)
  }

  /** A place of the screen, from how far across the band it is and how far along its travel. */
  #place(across: number, along: number): [number, number] {
    const a = this.#far ? 1 - along : along
    return this.#sideways ? [a * this.#W, across * this.#H] : [across * this.#W, a * this.#H]
  }

  /** What is still ahead of the band at `k` of its travel, as a polygon of the screen (moved by dx, dy for a layer that is not at its corner). */
  #ahead(k: number, dx = 0, dy = 0): string {
    const { point, S } = this.#a
    const [W, H] = [this.#W, this.#H]
    const pos = this.#travel.start + (this.#travel.end - this.#travel.start) * k
    const points: string[] = []
    const add = (x: number, y: number): void => {
      points.push(`${(x - dx).toFixed(1)}px ${(y - dy).toFixed(1)}px`)
    }
    if (this.#ring) {
      // The screen with a hole in it: its corners, then round the ring.
      for (const [x = 0, y = 0] of [
        [-0.02, -0.02],
        [1.02, -0.02],
        [1.02, 1.02],
        [-0.02, 1.02],
        [-0.02, -0.02],
      ])
        add(x * W, y * H)
      for (let i = 0; i <= 48; i++) {
        const turn = (i / 48) * Math.PI * 2
        add(point.x + Math.cos(turn) * pos * H, point.y + Math.sin(turn) * pos * H)
      }
      return `polygon(evenodd, ${points.join(', ')})`
    }
    for (let i = 0; i <= 32; i++) {
      const u = -0.02 + (1.04 * i) / 32
      const cc = clamp((u - this.#center) / 0.5, -1, 1)
      add(...this.#place(u, pos - S.curve * cc * cc))
    }
    add(...this.#place(1.02, pos + 3))
    add(...this.#place(-0.02, pos + 3))
    return `polygon(${points.join(', ')})`
  }

  /** What an element of the ring's own is while it stays kept: 1 while the ring is near, 0 once it has left it behind. */
  #kept(progress: number): number {
    const [from, to] = this.#passed
    return 1 - ease(clamp((progress - from) / Math.max(0.001, to - from)))
  }

  /** The old page goes, and the lean with it, however far in the page still is: the lean is a picture of the old page, and only the transition's cut keeps the new page clear of it. */
  #leave(): void {
    this.#transition?.skipTransition()
    this.#lean?.end()
    this.#lean = null
  }

  readonly #released = (event: Event): void => {
    this.#leave()
    if (event instanceof PointerEvent && event.isPrimary && event.button === 0) handOn(event)
  }

  /** The transition is over: its pictures have gone, and the page is the page again. */
  #settle(): void {
    this.#transition = null
    for (const clip of this.#clips) clip.cancel()
    this.#clips = []
    for (const type of INPUT) removeEventListener(type, this.#released, true)
    this.#root.removeAttribute(FLAG)
    rename(this.#unnamed)
    this.#a.keep?.removeAttribute(KEPT)
    // (Ended by the browser itself while the band ran: the old page has gone all the same.)
    if (this.#phase === 'run') this.#leave()
    if (this.#ended) state.playing = false
  }

  #run(): void {
    this.#runAt = performance.now()
    this.#rampFrom = this.#now.strength
    this.#breakFrom = this.#now.gather
    this.#phase = 'run'
  }

  /** The band runs over the page that is there, with no pictures to cut: the transition was skipped. */
  #after(changed: Promise<unknown>, frame: boolean): void {
    Promise.race([changed.catch(ignore), wait(PATIENCE)])
      .then(() => {
        if (this.#ended) return
        this.#leave()
        bringBack(document, this.#b.canvas)
        if (frame)
          requestAnimationFrame(() => {
            this.#run()
          })
        else this.#run()
      })
      .catch(ignore)
  }

  /** The pages are swapped inside a view transition, and the band runs once its pictures are up. */
  #turn(): void {
    this.#phase = 'turn'
    // The page under the lean is about to be another page: its picture stays as it is.
    this.#lean?.still()
    unname(document, this.#unnamed)
    this.#root.setAttribute(FLAG, '')
    // What a ring comes out from under is a layer of its own, over the band.
    if (this.#over !== null) this.#a.keep?.setAttribute(KEPT, '')
    let changed: Promise<unknown> = Promise.resolve()
    let late = false
    const vt = document.startViewTransition(async () => {
      // (A turn that was ended before this ran has turned the page already.)
      if (!this.#called) changed = this.#apply()
      late = !(await Promise.race([
        changed.then(
          () => true,
          () => true,
        ),
        wait(FREEZE).then(() => false),
      ]))
      if (late || this.#ended) return
      // (On the page that came, also when the document itself was swapped. The lean is a picture of the page that went, and goes with it.)
      if (!this.#skipped) {
        bringBack(document, this.#b.canvas)
        this.#root.setAttribute(FLAG, '')
      }
      unname(document, this.#unnamed)
    })
    this.#transition = vt
    void vt.finished.catch(ignore).then(() => {
      this.#settle()
    })
    vt.ready.then(
      () => {
        // A page that took too long is not waited for under a still picture: the band runs over it once it is there, with no pictures to cut, so the lean goes as the page comes.
        if (late) {
          vt.skipTransition()
          this.#after(changed, true)
          return
        }
        this.#cut()
        for (const type of INPUT) addEventListener(type, this.#released, { capture: true, passive: true })
        this.#run()
      },
      // No transition after all (the browser skipped it): the band still runs, over the new page.
      () => {
        this.#skipped = true
        this.#after(changed, false)
      },
    )
  }

  /** The old page is cut where the band is, and so is the lean's picture (a picture of the old page too); a ring's own layer goes once the ring has left it. */
  #cut(): void {
    const root = this.#root
    const veil = this.#veil
    const animate = (keyframes: PropertyIndexedKeyframes | Keyframe[], pseudoElement: string): void => {
      try {
        const animation = root.animate(keyframes, { duration: 1000, fill: 'both', easing: 'linear', pseudoElement })
        animation.pause()
        this.#clips.push(animation)
      } catch {
        // (A browser without the pseudo-element animations: the page is not cut, and the transition ends at once.)
      }
    }
    const clip = (pseudoElement: string, dx: number, dy: number): void => {
      animate({ clipPath: [this.#ahead(0, dx, dy), this.#ahead(1, dx, dy)] }, pseudoElement)
    }
    /** The same, as a dissolve: the veil lies over the layer and travels with the band. */
    const fade = (veilOf_: Veil, pseudoElement: string, dx: number, dy: number): void => {
      // Where the veil's first row is along the travel (CSS px from the side the band leaves), and from that, where its corner is.
      const corner = (k: number): string => {
        const a0 = (this.#travel.start + (this.#travel.end - this.#travel.start) * k) * this.#along - veilOf_.crest
        const from0 = this.#far ? this.#along - a0 - veilOf_.length : a0
        return this.#sideways ? `${(from0 - dx).toFixed(1)}px ${-dy}px` : `${-dx}px ${(from0 - dy).toFixed(1)}px`
      }
      const size = this.#sideways ? `${veilOf_.length}px ${this.#H}px` : `${this.#W}px ${veilOf_.length}px`
      const image = `url("${veilOf_.url}")`
      animate(
        {
          maskImage: [image, image],
          maskSize: [size, size],
          maskRepeat: ['no-repeat', 'no-repeat'],
          maskPosition: [corner(0), corner(1)],
        },
        pseudoElement,
      )
    }
    const cut = (pseudoElement: string, dx = 0, dy = 0): void => {
      if (veil === null) clip(pseudoElement, dx, dy)
      else fade(veil, pseudoElement, dx, dy)
    }
    cut('::view-transition-old(root)')
    // The lean is a picture of the old page too, and is cut where the old page is.
    const box = this.#lean?.canvas.getBoundingClientRect()
    if (box !== undefined) cut('::view-transition-new(sweep-lean)', box.left, box.top)
    // What the ring came out from under goes once the ring has left it behind (the picture of it, that is: a new page that still has it shows it as it is).
    if (this.#over !== null)
      animate(
        { opacity: [1, 1, 0, 0], offset: [0, this.#passed[0], this.#passed[1], 1] },
        '::view-transition-old(sweep-keep)',
      )
  }

  readonly #tick = (): boolean => {
    if (this.#ended || !state.playing) return false
    const { S } = this.#a
    const { gl, at, born } = this.#b
    const time = performance.now()
    let { gather, haze, progress, strength } = this.#now
    // The crest that leaves the point: how far out it is, as a share of the lean's field, and how strong.
    let crest = { along: 0, ring: 0 }
    if (this.#phase === 'waiting' || this.#phase === 'snap') {
      // (Over the beat as well: the page must not stand still while the blow waits.)
      const pull = clamp((time - this.#began) / (S.gather + S.beat))
      // The page goes on leaning in, from flat or from where a slide left it, up to hold, faster as it goes.
      gather = this.#leanFrom + Math.max(0, S.hold - this.#leanFrom) * ease(pull) * pull
      if (this.#a.held !== null) this.#hazeFrom = softened(this.#hazeFrom, S, time - this.#began)
      haze = this.#whole ? Math.max(this.#hazeFrom, Math.min(1, gather)) : this.#hazeFrom
      strength = (this.#whole ? 1 : 0.55) * ease(pull)
      progress = S.peek * ease(pull)
      if (this.#phase === 'snap') {
        // The blow: the rest of the way in to strike, in a share of snap (less from where the lean already is).
        const top = Math.max(S.strike, this.#snapFrom)
        const length = top > 0 ? S.snap * (1 - this.#snapFrom / top) : 0
        const k = length > 0 ? clamp((time - this.#readyAt) / length) : 1
        gather = this.#snapFrom + (top - this.#snapFrom) * land(k)
        haze = this.#hazeFrom + (1 - this.#hazeFrom) * ease(k)
        strength = Math.max(strength, ease(k))
        if (k >= 1) this.#turn()
      }
    } else if (this.#phase === 'run') {
      const since = time - this.#runAt
      const k = clamp(since / S.run)
      const go = Math.max(0, 1 - since / S.release) ** 2
      gather = this.#breakFrom * go
      haze = Math.min(1, this.#breakFrom) * go
      // The blow lands: a crest leaves the point as the page is let go, on a gather's own curves.
      const r = S.rippleRun > 0 ? clamp(since / S.rippleRun) : 1
      crest = {
        along: GATHER.peek + (1 - GATHER.peek) * (1 - (1 - r) ** 2.4),
        ring: S.ripple * (1 - r) ** 1.2 * ease(clamp(since / S.ramp)),
      }
      progress = S.peek + (1 - S.peek) * (1 - (1 - k) ** 2.4)
      // A crest fades all the way along; a front with a wake stays whole while it crosses, and goes at the end.
      strength =
        (this.#waked ? 1 - ease(clamp((k - 0.7) / 0.3)) : (1 - k) ** 1.2) *
        (this.#rampFrom + (1 - this.#rampFrom) * ease(clamp(since / S.ramp)))
      // (A page that has been let go keeps its lean, flat, for as long as the transition is up: the lean is one of its layers, and a layer taken out of the page ends the whole transition there and then.)
      for (const clip of this.#clips) clip.currentTime = clamp(progress) * 1000
      // Nothing of the old page is left on the screen: the transition ends, and the lean with it.
      if (this.#transition !== null && progress >= this.#gone) this.#leave()
      if (k >= 1) {
        this.end()
        return false
      }
    }
    this.#now = { gather, haze, progress, strength }
    this.#lean?.lean(gather, haze)
    this.#lean?.ripple(crest.along, crest.ring)
    this.#sunk?.to(gather)
    gl.uniform1f(at['uTime'] ?? null, (time - born) / 1000)
    gl.uniform1f(at['uProgress'] ?? null, progress)
    gl.uniform1f(at['uAlpha'] ?? null, clamp(strength * S.alpha, 0, 1.5))
    gl.uniform1f(at['uUnderA'] ?? null, this.#phase === 'run' ? this.#kept(progress) : 1)
    gl.uniform1f(at['uDusk'] ?? null, clamp(S.dusk) * clamp(gather))
    if (this.#over !== null) this.#clear()
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return true
  }
}

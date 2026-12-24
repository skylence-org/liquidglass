/*!
 * The behaviour and drawing of Liquid Glass UI's RangeSlider (github.com/bilalgursen/liquid-glass,
 * ce60ac1: controls/RangeSlider.tsx, controls/glass/runtime.ts). MIT License, Copyright (c) 2026
 * Bilal Abdullah Gürşen; full notice in switch-shader.ts.
 */

/**
 * A slider made of glass: Liquid Glass UI's RangeSlider, a track filled up to a frosted thumb that
 * swells into a clear lens while held, drawn by the renderer every glass of the page shares into a
 * canvas around the track. Its behaviour is a real range input's (keys, labels, forms, min, max,
 * step, the accessibility tree); the pointer is slider-input.ts's. Until the glass has drawn, and
 * wherever it cannot, glass.css draws a plain slider from the same element (the css tier).
 */

import { acquire, release } from './canvas.ts'
import type { ControlJob } from './control.ts'
import { loopOf, type FrameLoop } from './frames.ts'
import { fractionNow, remember, SliderGesture, watchSlider, type Reach } from './slider-input.ts'
import * as thumb from './slider-lens.ts'
import { Painted } from './slider-painted.ts'
import { themeOf } from './switch-input.ts'
import * as look from './switch-look.ts'
import { beamOf, hitOf, pageOf, watchScreen, type Lit } from './switch-page.ts'
import { PLAIN_QUERY } from './tier.ts'

export type { GlassSliderOptions, SliderSize } from './slider-lens.ts'

export type GlassSlider = {
  /** The tier drawing this slider right now: `webgl2` once its glass has drawn, else `css`. */
  readonly tier: 'css' | 'webgl2'
  /** Takes the glass off: listeners, observers and the canvas go, and the element is left as it was. Safe to call twice. */
  destroy(): void
}

const sliders = new WeakMap<HTMLElement, GlassSlider>()

/**
 * Makes a slider of glass of `element`, which holds an `<input type="range">`: the track,
 * sized by glass.css from `data-glass-size` (set from `size`) and as wide as the element. The
 * input stays the slider: read and set its `value`, `min`, `max` and `step`, give it a
 * `name`, listen for its `input` and `change`; the glass follows. One per element: calling it
 * again returns the slider the element has.
 */
export function createSlider(element: HTMLElement, options: thumb.GlassSliderOptions = {}): GlassSlider {
  const existing = sliders.get(element)
  if (existing !== undefined) return existing
  const input = element.querySelector('input')
  if (input === null) throw new Error('createSlider: the element holds no <input type="range">')
  const view = new SliderView(element, input, options)
  sliders.set(element, view)
  return view
}

type Renderer = NonNullable<ReturnType<typeof acquire>>

/** What draws a slider while it is on the webgl2 tier. */
type Drawing = { renderer: Renderer; loop: FrameLoop; canvas: HTMLCanvasElement; stop(): void }

class SliderView implements GlassSlider, Lit {
  readonly #element: HTMLElement
  readonly #input: HTMLInputElement
  readonly #size: thumb.SliderSize
  readonly #color: string | undefined
  readonly #options: thumb.SliderOptions
  readonly #allowed: boolean
  readonly #unit: number
  readonly #state
  readonly #block = look.lensBlock()
  readonly #light = look.light()
  readonly #job: ControlJob
  readonly #plain: MediaQueryList | undefined
  readonly #offs: (() => void)[]
  #drawing: Drawing | null = null
  #tier: 'css' | 'webgl2' = 'css'
  #drawn = false
  #dirty = true
  #visible = true
  #surface = ''
  #tokens = look.TOKENS.light
  readonly #painted = new Painted()
  /** The track's length in CSS px; the lens as last drawn (design units, stretched); the cursor light's aim (9999: none yet). */
  #length: number
  #lens = { x: 0, y: 0, hx: 0, hy: 0 }
  #aim = 9999
  #destroyed = false

  constructor(element: HTMLElement, input: HTMLInputElement, options: thumb.GlassSliderOptions) {
    this.#element = element
    this.#input = input
    this.#size = options.size ?? 'md'
    this.#color = options.color
    this.#options = thumb.optionsOf(options)
    this.#allowed = options.tier !== 'css'
    this.#unit = thumb.HEIGHTS[this.#size] / thumb.TRACK
    this.#length = element.offsetWidth
    this.#state = thumb.sliderState(fractionNow(input))
    this.#job = { width: 2, height: 2, dpr: 1, repaint: true, paint: this.#paint, block: this.#block }
    this.#plain = element.ownerDocument.defaultView?.matchMedia(PLAIN_QUERY)
    this.#plain?.addEventListener('change', this.#update)
    const gesture = new SliderGesture(element, input, this.#reach, this.#state, this.poke)
    this.#offs = [
      remember(element, this.#size, this.#color),
      gesture.stop,
      watchSlider(element, input, this.#changed, this.#resized),
    ]
    this.#changed()
    this.#update()
  }

  get tier(): 'css' | 'webgl2' {
    return this.#tier
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    sliders.delete(this.#element)
    this.#plain?.removeEventListener('change', this.#update)
    this.#stop()
    for (const off of this.#offs.toReversed()) off()
  }

  /** Something may have changed: the next frame looks. */
  readonly poke = (): void => {
    this.#drawing?.loop.request(this.#tick)
  }

  keyed(focused: Element | null, down: boolean): void {
    const l = this.#light
    const host = this.#element
    const held = down && focused !== null && (host.contains(focused) || focused.contains(host))
    if (held && !l.key && !l.press) l.x = l.y = 0
    l.key = held
    this.poke()
  }

  lifted(): void {
    this.#light.press = false
    this.poke()
  }

  /** The value, or its range, changed: the css tier's fill follows, and the glass on its next frame. */
  readonly #changed = (): void => {
    if (this.#destroyed) return
    this.#element.style.setProperty('--glass-slider-fill', String(fractionNow(this.#input)))
    this.poke()
  }

  readonly #resized = (): void => {
    const length = this.#element.offsetWidth
    if (length === this.#length) return
    this.#length = length
    this.#dirty = true
    this.#drawing?.canvas.setAttribute('style', thumb.styleOf(this.#size, length))
    this.poke()
  }

  /** The track as the pointer meets it, the thumb where it is drawn now (unstretched). */
  readonly #reach = (): Reach => {
    // Without the glass nothing steps the thumb (#tick): it is where the input's value is.
    if (this.#drawing === null) this.#state.value = { x: fractionNow(this.#input), v: 0 }
    const units = Math.max(this.#length / this.#unit, 1)
    const lens = thumb.lensOf(this.#state, units, this.#options)
    return { length: this.#length, unit: this.#unit, thumb: { x: lens.x - thumb.MARGIN.x, hx: lens.hx } }
  }

  /** Starts or stops the glass, then picks the tier: webgl2 once it has drawn, else css. */
  readonly #update = (): void => {
    if (this.#destroyed) return
    const wanted = this.#allowed && this.#plain?.matches !== true
    if (wanted && this.#drawing === null) this.#drawing = this.#start()
    if (!wanted) this.#stop()
    this.#apply()
  }

  #apply(): void {
    this.#tier = this.#drawing !== null && this.#drawn ? 'webgl2' : 'css'
    this.#element.dataset['glassTier'] = this.#tier
  }

  #start(): Drawing | null {
    const doc = this.#element.ownerDocument
    const win = doc.defaultView
    const renderer = win === null ? null : acquire(doc, win)
    if (win === null || renderer === null) return null
    const loop = loopOf(win)
    const canvas = doc.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.setAttribute('style', thumb.styleOf(this.#size, this.#length))
    this.#element.append(canvas)
    this.#dirty = true
    const page = pageOf(doc, loop)
    page.views.add(this)
    const offs = [
      watchScreen(canvas, (visible) => {
        this.#visible = visible ?? this.#visible
        this.#dirty ||= visible !== false
        this.poke()
      }),
      renderer.onContext((lost) => {
        this.#drawn &&= !lost
        this.#dirty ||= !lost
        this.#apply()
        this.poke()
      }),
    ]
    loop.lean(this.#tick)
    loop.request(this.#tick)
    const stop = (): void => {
      for (const off of offs) off()
      page.views.delete(this)
      if (page.views.size === 0) page.stop()
      loop.remove(this.#tick)
      renderer.forget(canvas)
      canvas.remove()
      release(doc, win)
    }
    return { renderer, loop, canvas, stop }
  }

  #stop(): void {
    this.#drawing?.stop()
    this.#drawing = null
    this.#drawn = false
  }

  /** A frame: the thumb steps, and the slider is drawn again if it moved, or only its light changed. */
  readonly #tick = (dt: number, relight: boolean): boolean => {
    const drawing = this.#drawing
    if (this.#destroyed || drawing === null) return false
    const { loop, canvas } = drawing
    const units = Math.max(this.#length / this.#unit, 1)
    const moving = thumb.stepSlider(this.#state, fractionNow(this.#input), units, dt, loop.still, this.#options)
    if (!this.#visible) return moving
    const { hx, hy } = this.#lens
    const dark = themeOf(canvas) === 'dark'
    const lit = look.stepLight(
      this.#light,
      this.#block,
      this.#light.press ? null : hitOf(beamOf(canvas.ownerDocument), canvas, this.#element, this.#lens, this.#unit),
      { half: Math.max(hx, hy), unit: this.#unit, dark },
      dt,
      loop.still,
    )
    if (moving || this.#dirty) {
      this.#render(drawing, this.#dirty)
      this.#dirty = false
    } else if ((relight && this.#aimed(drawing)) || lit.changed) this.#present(drawing, false)
    return moving || lit.moving
  }

  /** Works out the lens and its block, and draws it. `refresh`: what the glass sits on is read again. */
  #render(drawing: Drawing, refresh: boolean): void {
    const { canvas } = drawing
    const tokens = look.TOKENS[themeOf(canvas)]
    this.#tokens = tokens
    const dpr = look.dprOf(canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1)
    const unit = this.#unit
    const [width, height] = look.deviceSize(thumb.frameOf(this.#size, this.#length), dpr)
    Object.assign(this.#job, { width, height, dpr })
    const lens = thumb.lensOf(this.#state, Math.max(this.#length / unit, 1), this.#options)
    // What the glass sits on (a card, the page) comes from CSS, so nested glass matches it.
    if (refresh || this.#surface === '')
      this.#surface = getComputedStyle(canvas).getPropertyValue('--glass-surface').trim() || tokens.surface
    look.writeLens(this.#block, lens, { width, height, unit, dpr }, this.#surface, tokens)
    this.#lens = { x: lens.x, y: lens.y, hx: lens.hx * lens.stretchX, hy: lens.hy * lens.stretchY }
    this.#aimed(drawing)
    this.#present(drawing, true)
  }

  /** Draws the slider with its block as it stands; `fresh`: its track may show something new. */
  #present({ renderer, canvas }: Drawing, fresh: boolean): void {
    const { width, height } = this.#job
    const { x } = this.#state.value
    const track = `${this.#tokens.track} ${this.#color ?? this.#tokens.accent} ${this.#length} ${width} ${height}`
    Object.assign(this.#job, this.#painted.next(x, track, fresh, this.#unit, this.#length))
    const drawn = renderer.controls.draw(canvas, this.#job) === 'drawn'
    if (!drawn || this.#job.repaint) this.#painted.shows(x, drawn ? track : '')
    if (drawn === this.#drawn) return
    this.#drawn = drawn
    this.#apply()
  }

  readonly #paint = (ctx: CanvasRenderingContext2D): void => {
    const accent = this.#color ?? this.#tokens.accent
    thumb.paintTrack(ctx, this.#unit, this.#length, this.#state.value.x, this.#tokens.track, accent)
  }

  /** Aims the cursor light. False when it lands where it already was: nothing to draw again. */
  #aimed({ canvas, loop }: Drawing): boolean {
    const rect = canvas.getBoundingClientRect()
    const unit = this.#unit
    const { cursor } = loop
    const dx = cursor.x - (rect.left + this.#lens.x * unit)
    const dy = cursor.y - (rect.top + this.#lens.y * unit)
    const { aim, changed } = look.aimLight(this.#block, this.#aim, dx, dy, cursor.mix)
    this.#aim = aim
    return changed
  }
}

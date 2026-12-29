/*!
 * The behaviour and drawing of Liquid Glass UI's Checkbox (github.com/bilalgursen/liquid-glass, ce60ac1:
 * controls/Checkbox.tsx and the loop, cursor light and pointer light of controls/glass/runtime.ts).
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in switch-shader.ts.
 */

/**
 * A checkbox made of glass: Liquid Glass UI's Checkbox, a clear glass cap over a recessed box that
 * fills with the accent and draws its check in when checked, and swells under a press. It is drawn
 * by the renderer every glass of the page shares (webgl.ts, its controls) into a canvas around the
 * box. Its behaviour is a real checkbox's: the input covers the box and takes the click, so focus,
 * Space, labels, forms and the accessibility tree are the browser's. Until the glass has drawn,
 * and wherever it cannot (no WebGL2, reduced transparency, more contrast, forced colours),
 * glass.css draws a plain checkbox from the same element (the css tier).
 */

import { acquire, release } from './canvas.ts'
import { press, remember } from './checkbox-input.ts'
import * as cap from './checkbox-look.ts'
import type { ControlJob } from './control.ts'
import { loopOf, type FrameLoop } from './frames.ts'
import { ownOf, themeOf, watchChecked } from './switch-input.ts'
import * as look from './switch-look.ts'
import { beamOf, hitOf, pageOf, watchScreen, type Lit } from './switch-page.ts'
import { PLAIN_QUERY } from './tier.ts'
import type { Renderer } from './webgl.ts'

export type { CheckboxShape, CheckboxSize, GlassCheckboxOptions } from './checkbox-look.ts'

export type GlassCheckbox = {
  /** The tier drawing this checkbox right now: `webgl2` once its glass has drawn, else `css`. */
  readonly tier: 'css' | 'webgl2'
  /** Takes the glass off: listeners, observers and the canvas go, and the element is left as it was. Safe to call twice. */
  destroy(): void
}

const checkboxes = new WeakMap<HTMLElement, GlassCheckbox>()

/**
 * Makes a checkbox of glass of `element`, which holds an `<input type="checkbox">`: the box, sized
 * by glass.css from `data-glass-size` (set from `size`) and rounded from `data-glass-shape`. The
 * input stays the checkbox: read and set its `checked`, give it a `name` and a `value`, listen for
 * its `change`; the glass follows. One per element: calling it again returns the checkbox the
 * element has.
 */
export function createCheckbox(element: HTMLElement, options: cap.GlassCheckboxOptions = {}): GlassCheckbox {
  const existing = checkboxes.get(element)
  if (existing !== undefined) return existing
  const input = element.querySelector('input')
  if (input === null) throw new Error('createCheckbox: the element holds no <input type="checkbox">')
  const view = new CheckboxView(element, input, options)
  checkboxes.set(element, view)
  return view
}

/** What draws a checkbox while it is on the webgl2 tier. */
type Drawing = { renderer: Renderer; loop: FrameLoop; canvas: HTMLCanvasElement; stop(): void }

class CheckboxView implements GlassCheckbox, Lit {
  readonly #element: HTMLElement
  readonly #input: HTMLInputElement
  readonly #options: {
    size: cap.CheckboxSize
    shape: cap.CheckboxShape
    color: string | undefined
    swell: number
    pressSpeed: number
    pressBounce: number
  }
  readonly #allowed: boolean
  readonly #frame: { width: number; height: number; unit: number }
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
  #scheme: 'light' | 'dark' = 'light'
  #painted = ''
  /** The lens's centre and half size as last drawn (design units), and where the cursor light points (9999: nowhere yet). */
  #lens = { x: 0, y: 0, hx: 0, hy: 0 }
  #aim = 9999
  #destroyed = false

  constructor(element: HTMLElement, input: HTMLInputElement, options: cap.GlassCheckboxOptions) {
    this.#element = element
    this.#input = input
    this.#options = {
      size: ownOf(element, 'glassSize', ['sm', 'md', 'lg'], options.size ?? 'md'),
      shape: ownOf(element, 'glassShape', ['rounded', 'circle'], options.shape ?? 'rounded'),
      color: options.color,
      swell: options.swell ?? cap.DEFAULTS.swell,
      pressSpeed: options.pressSpeed ?? cap.DEFAULTS.pressSpeed,
      pressBounce: options.pressBounce ?? cap.DEFAULTS.pressBounce,
    }
    this.#allowed = options.tier !== 'css'
    this.#frame = cap.frameOf(this.#options.size)
    this.#state = cap.checkboxState(input.checked)
    this.#job = { width: 2, height: 2, dpr: 1, repaint: true, paint: this.#paint, block: this.#block }
    this.#plain = element.ownerDocument.defaultView?.matchMedia(PLAIN_QUERY)
    this.#plain?.addEventListener('change', this.#update)
    this.#offs = [
      remember(element, this.#options),
      press(element, input, this.#state, this.poke),
      watchChecked(input, this.poke),
    ]
    this.#update()
  }

  get tier(): 'css' | 'webgl2' {
    return this.#tier
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    checkboxes.delete(this.#element)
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
    const { unit, width, height } = this.#frame
    canvas.setAttribute(
      'style',
      `left:${-cap.MARGIN.x * unit}px;top:${-cap.MARGIN.top * unit}px;width:${width}px;height:${height}px`,
    )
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

  /** A frame: the fill and the press step, and the checkbox is drawn again if they moved, or only its light changed. */
  readonly #tick = (dt: number, relight: boolean): boolean => {
    const drawing = this.#drawing
    if (this.#destroyed || drawing === null) return false
    const { loop, canvas } = drawing
    const moving = cap.stepCheckbox(this.#state, this.#input.checked, dt, loop.still, this.#options)
    if (!this.#visible) return moving
    const { hx, hy } = this.#lens
    if (this.#dirty) this.#scheme = themeOf(this.#element)
    const dark = this.#scheme === 'dark'
    const lit = look.stepLight(
      this.#light,
      this.#block,
      this.#light.press
        ? null
        : hitOf(beamOf(canvas.ownerDocument), canvas, this.#element, this.#lens, this.#frame.unit),
      { half: Math.max(hx, hy), unit: this.#frame.unit, dark },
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
    const tokens = look.TOKENS[this.#scheme]
    const dpr = look.dprOf(canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1)
    const [width, height] = look.deviceSize(this.#frame, dpr)
    Object.assign(this.#job, { width, height, dpr })
    const lens = cap.lensOf(this.#state, cap.RADII[this.#options.shape], this.#options.swell)
    // What the glass sits on (a card, the page) comes from CSS, so nested glass matches it.
    if (refresh || this.#surface === '')
      this.#surface = getComputedStyle(canvas).getPropertyValue('--glass-surface').trim() || tokens.surface
    look.writeLens(this.#block, lens, { width, height, unit: this.#frame.unit, dpr }, this.#surface, tokens, [
      tokens.frostCenter,
      tokens.frostEdge,
    ])
    this.#lens = { x: lens.x, y: lens.y, hx: lens.hx, hy: lens.hy }
    this.#aimed(drawing)
    this.#present(drawing, true)
  }

  /** Draws the checkbox with its block as it stands; `fresh`: its box may show something new. */
  #present({ renderer, canvas }: Drawing, fresh: boolean): void {
    const { width, height } = this.#job
    const key = `${cap.filled(this.#state)} ${this.#scheme} ${this.#accent()} ${width} ${height}`
    this.#job.repaint = fresh && key !== this.#painted
    const drawn = renderer.controls.draw(canvas, this.#job) === 'drawn'
    this.#painted = drawn ? key : ''
    if (drawn === this.#drawn) return
    this.#drawn = drawn
    this.#apply()
  }

  #accent(): string {
    return this.#options.color ?? look.TOKENS[this.#scheme].accent
  }

  readonly #paint = (ctx: CanvasRenderingContext2D): void => {
    const radius = cap.RADII[this.#options.shape]
    cap.paintBox(ctx, this.#frame.unit, radius, cap.filled(this.#state), cap.WELL[this.#scheme], this.#accent())
  }

  /** Aims the cursor light. False when it lands where it already was: nothing to draw again. */
  #aimed({ canvas, loop }: Drawing): boolean {
    const rect = canvas.getBoundingClientRect()
    const { unit } = this.#frame
    const { cursor } = loop
    const dx = cursor.x - (rect.left + this.#lens.x * unit)
    const dy = cursor.y - (rect.top + this.#lens.y * unit)
    const { aim, changed } = look.aimLight(this.#block, this.#aim, dx, dy, cursor.mix)
    this.#aim = aim
    return changed
  }
}

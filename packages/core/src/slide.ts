/*!
 * The behaviour and drawing of Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass,
 * ce60ac1: glass-slide-to-confirm.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts.
 */

/**
 * A slide to confirm: a track with a thumb that is dragged to the end to run one deliberate action,
 * and springs back when let go early. Its behaviour is a native slider's (an `<input type="range">`
 * takes focus, the keys and the accessibility tree: arrow keys move the thumb in tenths, Home and
 * End go to either end, a held Space or Enter glides it to the end); the pointer is slide-input.ts's,
 * the springs slide-motion.ts's. glass.css draws the plain thumb (the css tier).
 */

import { loopOf, type FrameLoop } from './frames.ts'
import { SlideGlass } from './slide-glass.ts'
import { SlideGesture, type SlideHost } from './slide-input.ts'
import { stepSlide, newSlide, geometryOf, type Drive, type Geometry, type SlideState } from './slide-motion.ts'
import {
  buildParts,
  DEFAULTS,
  HINT_EVERY,
  NUDGE_BY,
  writeText,
  type GlassSlideToConfirmOptions,
  type Parts,
} from './slide-options.ts'
import { Run, type RunHost } from './slide-run.ts'
import { frameOf } from './slide-shape.ts'
import { Shimmer } from './slide-shimmer.ts'
import { mark, measure, textOf, update } from './slide-mark.ts'
import { SlideWriter } from './slide-write.ts'

export type { GlassSlideToConfirmOptions, SlideSize } from './slide-options.ts'

export type GlassSlideToConfirm = {
  /** The tier drawing the thumb right now: `webgl2` once its glass has drawn, else `css`. */
  readonly tier: 'css' | 'webgl2'
  /** `idle`, `pending` while `onConfirm` runs, `success` once it has. */
  readonly state: SlideState
  /** Opens the track again after a success (as `resetAfter` does), and sends the thumb home. */
  reset(): void
  /** Changes options: the callbacks, the labels, `threshold`, `resetAfter`, `hint`, `shimmer`, `size`, `color`, `ink`, `fill`, `mirror`, `disabled`, `text`. (`icon` and `tier` are read once, as the slide is made.) */
  set(options: Partial<GlassSlideToConfirmOptions> & { text?: string }): void
  /** Takes it off: listeners, observers and the markup go, and the element is as it was. Safe to call twice. */
  destroy(): void
}

const slides = new WeakMap<HTMLElement, GlassSlideToConfirm>()

/**
 * Makes a slide to confirm of `element`: its text is the instruction ("Slide to send $240"), and
 * the track fills the element's width at the height `size` gives it (glass.css). One per element:
 * calling it again returns the slide the element has.
 */
export function createSlideToConfirm(element: HTMLElement, options: GlassSlideToConfirmOptions): GlassSlideToConfirm {
  const existing = slides.get(element)
  if (existing !== undefined) return existing
  const view = new SlideView(element, options)
  slides.set(element, view)
  return view
}

class SlideView implements GlassSlideToConfirm {
  readonly #element: HTMLElement
  readonly #loop: FrameLoop
  readonly #original: ChildNode[]
  readonly #restore: () => void
  readonly #parts: Parts
  readonly #writer: SlideWriter
  readonly #shimmer: Shimmer
  readonly #gesture: SlideGesture
  readonly #slide = newSlide('idle')
  readonly #io: IntersectionObserver
  readonly #ro: ResizeObserver
  readonly #nudge: number
  readonly #runner: Run
  readonly #glass: SlideGlass | null
  #options: GlassSlideToConfirmOptions
  #text: string
  #geo: Geometry = geometryOf(1, 1, 1, 0, 0)
  #visible = true
  #destroyed = false
  #nudged = false
  #moved = true

  constructor(element: HTMLElement, options: GlassSlideToConfirmOptions) {
    const win = element.ownerDocument.defaultView
    if (win === null) throw new Error('createSlideToConfirm: the element is in no window')
    this.#element = element
    this.#loop = loopOf(win)
    this.#options = options
    this.#text = textOf(element, options.icon)
    this.#original = [...element.childNodes]
    this.#restore = mark(element, options)
    this.#runner = new Run(this.#runHost())
    this.#parts = buildParts(element, this.#text, options, this.#shimmers())
    this.#writer = new SlideWriter(this.#parts)
    this.#shimmer = new Shimmer(
      () => this.#parts,
      () => this.#shimmers() && this.#visible && !this.#writer.faded && !this.#loop.still,
    )
    this.#gesture = new SlideGesture(element, this.#parts.input, this.#gestureHost())
    this.#glass =
      options.tier === 'css'
        ? null
        : SlideGlass.create(element, this.#parts, this.#loop, this.#wake, () => this.#options.mirror === true)
    if (this.#glass !== null) this.#loop.lean(this.#tick)
    this.#io = new win.IntersectionObserver(([entry]) => {
      this.#visible = entry?.isIntersecting ?? true
      this.#shimmer.sync()
      this.#wake()
    })
    this.#io.observe(element)
    this.#ro = new win.ResizeObserver(() => {
      this.#measure()
      this.#moved = true
      this.#wake()
    })
    this.#ro.observe(element)
    this.#nudge = win.setInterval(this.#hint, HINT_EVERY)
    element.dataset['glassTier'] = 'css'
    this.#measure()
    this.#tick(0, false)
    this.#shimmer.sync()
  }

  #runHost(): RunHost {
    return {
      element: this.#element,
      parts: () => this.#parts,
      slide: this.#slide,
      options: () => this.#options,
      release: () => {
        this.#gesture.release()
      },
      request: this.#wake,
      repaint: () => {
        this.#paint()
      },
    }
  }

  #gestureHost(): SlideHost {
    return {
      slide: this.#slide,
      usable: () => this.#usable(),
      commit: () => {
        this.#commit()
      },
      wake: this.#wake,
      touched: () => {
        this.#nudged = true
      },
      threshold: () => this.#options.threshold ?? DEFAULTS.threshold,
      place: () => ({ left: this.#geo.pad + this.#slide.x.x, d: this.#geo.d, travel: this.#geo.travel }),
    }
  }

  get tier(): 'css' | 'webgl2' {
    return this.#glass?.shown === true ? 'webgl2' : 'css'
  }

  get state(): SlideState {
    return this.#runner.state
  }

  reset(): void {
    if (this.state === 'success') this.#runner.toIdle(false)
  }

  set(next: Partial<GlassSlideToConfirmOptions> & { text?: string }): void {
    const { text, ...rest } = next
    const read = (): string => `${this.#label()}|${this.#shimmers()}`
    const before = read()
    this.#options = { ...this.#options, ...rest }
    const o = this.#options
    if (text !== undefined) this.#text = text
    if (read() !== before) this.#paint()
    this.#parts.input.disabled = o.disabled === true
    // Disabled before the thumb is at the end (held, or let go there and on its way): it goes back, and nothing is confirmed.
    // An action already started runs on.
    if (o.disabled === true && !this.#slide.arrived && !this.#slide.reopening) {
      this.#gesture.release()
      this.#slide.locked = false
    }
    update(this.#element, o)
    this.#measure()
    this.#glass?.read()
    this.#moved = true
    this.#wake()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    slides.delete(this.#element)
    this.#loop.remove(this.#tick)
    this.#gesture.stop()
    this.#shimmer.stop()
    this.#io.disconnect()
    this.#ro.disconnect()
    clearInterval(this.#nudge)
    this.#runner.stop()
    this.#glass?.destroy()
    this.#element.replaceChildren(...this.#original)
    this.#restore()
  }

  /** The thumb can be moved: the slide is idle, enabled and not locked. */
  #usable(): boolean {
    // (:disabled, not the option alone: an input in a disabled fieldset is disabled too.)
    return !this.#slide.locked && !this.#parts.input.matches(':disabled') && this.state === 'idle'
  }

  #shimmers(): boolean {
    return (this.#options.shimmer ?? DEFAULTS.shimmer) && !this.#runner.failed && this.#options.disabled !== true
  }

  /** The thumb is let go at the end: it stays there, and the track draws into it. */
  #commit(): void {
    this.#slide.locked = true
    this.#gesture.release()
  }

  /** The instruction, as it reads now (the error's after a failure). */
  #label(): string {
    return this.#runner.failed ? (this.#options.errorLabel ?? this.#text) : this.#text
  }

  #paint(): void {
    writeText(this.#parts, this.#label(), this.#shimmers())
    this.#shimmer.sync(true)
  }

  #measure(): void {
    this.#geo = measure(this.#element, this.#parts)
    if (this.#slide.arrived && this.#gesture.said.input === 'none')
      this.#slide.x.x = this.#slide.tail.x = this.#geo.travel
  }

  readonly #hint = (): void => {
    const idle = this.#gesture.said.input === 'none' && this.#usable()
    if (this.#nudged || !(this.#options.hint ?? DEFAULTS.hint) || !idle || !this.#visible || this.#loop.still) return
    this.#slide.x.v = NUDGE_BY * this.#geo.d
    this.#wake()
  }

  readonly #wake = (): void => {
    this.#loop.request(this.#tick)
  }

  #drive(): Drive {
    const said = this.#gesture.said
    return {
      input: said.input,
      dragGoal: said.dragGoal,
      keyValue: said.keyValue,
      state: this.state,
      lensOn: this.#glass?.on === true,
      custom: this.#options.icon !== undefined,
      fill: this.#options.fill ?? DEFAULTS.fill,
    }
  }

  /** A frame: every spring steps, the result is written, and the glass thumb is drawn over it. */
  readonly #tick = (dt: number, _relight: boolean): boolean => {
    if (this.#destroyed) return false
    const glass = this.#glass
    const still = this.#loop.still
    if (still) glass?.stop(this.#slide)
    else glass?.start(this.#visible)
    const drive = this.#drive()
    const stepped = stepSlide(this.#slide, this.#geo, drive, dt, still)
    // Space or Enter held all the way: the thumb is at the end, and let go there.
    if (stepped.held) this.#commit()
    if (stepped.arrived) void this.#runner.start()
    const frame = frameOf(this.#slide, this.#geo, drive.input, drive.lensOn, drive.fill)
    if (glass?.on === true) glass.ground.read(this.#element)
    this.#writer.write(frame, drive.lensOn)
    this.#shimmer.sync()
    if (glass === null) return stepped.moving
    if (this.#element.dataset['glassTier'] !== this.tier) this.#element.dataset['glassTier'] = this.tier
    if (stepped.kicked) glass.celebrate()
    const moved = stepped.moving || this.#moved
    this.#moved = false
    const lit = glass.step(dt, still)
    const { slide, geo } = { slide: this.#slide, geo: this.#geo }
    const g = { slide, geo, frame, state: this.state, input: drive.input, fill: drive.fill, repaint: moved }
    return glass.draw(g) || lit || stepped.moving
  }
}

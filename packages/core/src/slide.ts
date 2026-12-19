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
import { SlideGesture } from './slide-input.ts'
import { stepSlide, newSlide, geometryOf, type Drive, type Geometry, type SlideState } from './slide-motion.ts'
import {
  buildParts,
  DEFAULTS,
  HINT_EVERY,
  NUDGE_BY,
  showStatus,
  statusOf,
  writeText,
  type GlassSlideToConfirmOptions,
  type Parts,
} from './slide-options.ts'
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
  /** Changes options: the callbacks, the labels, `threshold`, `resetAfter`, `hint`, `shimmer`, `size`, `color`, `ink`, `fill`, `disabled`, `text`. */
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
  #options: GlassSlideToConfirmOptions
  #text: string
  #geo: Geometry = geometryOf(1, 1, 1, 0, 0)
  #state: SlideState = 'idle'
  #failed = false
  #touched = false
  #visible = true
  #alive = true
  #destroyed = false
  #status = ''
  #nudged = false
  #after: ReturnType<typeof setTimeout> | undefined

  constructor(element: HTMLElement, options: GlassSlideToConfirmOptions) {
    const win = element.ownerDocument.defaultView
    if (win === null) throw new Error('createSlideToConfirm: the element is in no window')
    this.#element = element
    this.#loop = loopOf(win)
    this.#options = options
    this.#text = textOf(element, options.icon)
    this.#original = [...element.childNodes]
    this.#restore = mark(element, options)
    this.#parts = buildParts(element, this.#text, options, this.#shimmers())
    this.#writer = new SlideWriter(this.#parts)
    this.#shimmer = new Shimmer(
      () => this.#parts,
      () => this.#shimmers() && this.#visible && !this.#writer.faded && !this.#loop.still,
    )
    this.#gesture = new SlideGesture(element, this.#parts.input, {
      slide: this.#slide,
      usable: () => this.#usable(),
      commit: () => {
        this.#commit()
      },
      wake: () => {
        this.#loop.request(this.#tick)
      },
      touched: () => {
        this.#nudged = true
      },
      threshold: () => this.#options.threshold ?? DEFAULTS.threshold,
      place: () => ({ left: this.#geo.pad + this.#slide.x.x, d: this.#geo.d, travel: this.#geo.travel }),
    })
    this.#io = new win.IntersectionObserver(([entry]) => {
      this.#visible = entry?.isIntersecting ?? true
      this.#shimmer.sync()
    })
    this.#io.observe(element)
    this.#ro = new win.ResizeObserver(() => {
      this.#measure()
      this.#loop.request(this.#tick)
    })
    this.#ro.observe(element)
    this.#nudge = win.setInterval(this.#hint, HINT_EVERY)
    element.dataset['glassTier'] = 'css'
    this.#measure()
    this.#tick(0, false)
    this.#shimmer.sync()
  }

  get tier(): 'css' | 'webgl2' {
    return 'css'
  }

  get state(): SlideState {
    return this.#state
  }

  reset(): void {
    if (this.#state === 'success') this.#toIdle(false)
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
    update(this.#element, o)
    this.#measure()
    this.#loop.request(this.#tick)
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    this.#alive = false
    slides.delete(this.#element)
    this.#loop.remove(this.#tick)
    this.#gesture.stop()
    this.#shimmer.stop()
    this.#io.disconnect()
    this.#ro.disconnect()
    clearInterval(this.#nudge)
    clearTimeout(this.#after)
    this.#element.replaceChildren(...this.#original)
    this.#restore()
  }

  /** The thumb can be moved: the slide is idle, enabled and not locked. */
  #usable(): boolean {
    return !this.#slide.locked && this.#options.disabled !== true && this.#state === 'idle'
  }

  #shimmers(): boolean {
    return (this.#options.shimmer ?? DEFAULTS.shimmer) && !this.#failed && this.#options.disabled !== true
  }

  /** The thumb is let go at the end: it stays there, and the track draws into it. */
  #commit(): void {
    this.#slide.locked = true
    this.#gesture.release()
  }

  /** The instruction, as it reads now (the error's after a failure). */
  #label(): string {
    return this.#failed ? (this.#options.errorLabel ?? this.#text) : this.#text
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
    this.#loop.request(this.#tick)
  }

  #drive(): Drive {
    const said = this.#gesture.said
    return {
      input: said.input,
      dragGoal: said.dragGoal,
      keyValue: said.keyValue,
      state: this.#state,
      lensOn: false,
      custom: this.#options.icon !== undefined,
      fill: this.#options.fill ?? DEFAULTS.fill,
    }
  }

  /** A frame: every spring steps, and the result is written. */
  readonly #tick = (dt: number, _relight: boolean): boolean => {
    if (this.#destroyed) return false
    const still = this.#loop.still
    const drive = this.#drive()
    const stepped = stepSlide(this.#slide, this.#geo, drive, dt, still)
    // Space or Enter held all the way: the thumb is at the end, and let go there.
    if (stepped.held) this.#commit()
    if (stepped.arrived) void this.#run()
    this.#writer.write(frameOf(this.#slide, this.#geo, drive.input, false, drive.fill), false)
    this.#shimmer.sync()
    return stepped.moving
  }

  /** The thumb reached the end: `onConfirm` runs, and the state follows it. */
  async #run(): Promise<void> {
    this.#touched = true
    this.#setState('pending', false)
    try {
      await this.#options.onConfirm()
      if (this.#alive) this.#setState('success', false)
    } catch (error) {
      if (this.#alive) this.#toIdle(true)
      this.#options.onConfirmError?.(error)
    }
  }

  /** A success opens the track again after `resetAfter` ms, if it is asked to. */
  #reset(state: SlideState): void {
    clearTimeout(this.#after)
    const ms = this.#options.resetAfter ?? DEFAULTS.resetAfter
    if (state !== 'success' || ms <= 0) return
    this.#after = setTimeout(() => {
      if (this.#alive) this.#toIdle(false)
    }, ms)
  }

  #toIdle(failed: boolean): void {
    this.#setState('idle', failed)
    // The track opens first; the thumb waits at the end and then goes home as it is.
    const s = this.#slide
    if (s.locked) {
      s.arrived = false
      s.reopening = true
      this.#gesture.release()
    }
    this.#loop.request(this.#tick)
  }

  #setState(state: SlideState, failed: boolean): void {
    this.#state = state
    const changed = failed !== this.#failed
    this.#failed = failed
    const el = this.#element
    const { input } = this.#parts
    el.dataset['state'] = state
    if (failed) el.dataset['failed'] = ''
    else delete el.dataset['failed']
    input.setAttribute('aria-busy', String(state === 'pending'))
    const text = statusOf(state, this.#options)
    // The last status stays written while the track opens again, so it leaves with the track's edge.
    if (text !== '' && text !== this.#status) {
      this.#status = text
      showStatus(this.#parts, text, this.#touched)
    }
    this.#parts.live.textContent = text === '' && failed ? (this.#options.errorLabel ?? '') : text
    if (changed) this.#paint()
    this.#reset(state)
    this.#loop.request(this.#tick)
  }
}

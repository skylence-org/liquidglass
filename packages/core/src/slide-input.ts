/*!
 * The behaviour of Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-slide-to-confirm.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * switch-shader.ts.
 */

/**
 * What a slide to confirm hears (slide.ts): a pointer on the thumb, the arrow keys, Home, End, a
 * held Space or Enter, and the native slider's own `input` event (an assistive technology that
 * adjusts the slider). Each says where the thumb should go and when it has been let go.
 */

import { clamp } from './motion.ts'
import { FLICK, type Slide, type SlideInput } from './slide-motion.ts'

/** What the gesture needs of the slide it moves. */
export type SlideHost = {
  slide: Slide
  /** The thumb can be moved: the slide is idle, enabled and not locked. */
  usable(): boolean
  /** The thumb is let go at the end (or past the threshold): the action starts. */
  commit(): void
  /** Something moved: the next frame looks. */
  wake(): void
  /** A thumb moved by hand: the idle nudge stops, the lens starts. */
  touched(): void
  threshold(): number
  /** The thumb's left edge from the track's start, its diameter and its travel, in CSS px. */
  place(): { left: number; d: number; travel: number }
}

/** What the gesture says on this frame (the same fields slide-motion.ts reads). */
export type Said = { input: SlideInput; dragGoal: number; keyValue: number }

const STEPS: Record<string, number> = {
  ArrowRight: 0.1,
  ArrowUp: 0.1,
  ArrowLeft: -0.1,
  ArrowDown: -0.1,
  PageUp: 0.2,
  PageDown: -0.2,
}
/** A press this many px beside the thumb still picks it up. */
const GRAB = 10

export class SlideGesture {
  readonly said: Said = { input: 'none', dragGoal: 0, keyValue: 0 }
  readonly #element: HTMLElement
  readonly #input: HTMLInputElement
  readonly #host: SlideHost
  /** The one pointer a drag follows (a second finger changes nothing), where the thumb was grabbed, and where it has been lately (for a flick). */
  #finger = -1
  #grab = 0
  #trail: { x: number; t: number }[] = []

  constructor(element: HTMLElement, input: HTMLInputElement, host: SlideHost) {
    this.#element = element
    this.#input = input
    this.#host = host
    element.addEventListener('pointerdown', this.#down)
    element.addEventListener('pointermove', this.#move)
    element.addEventListener('pointerup', this.#up)
    element.addEventListener('pointercancel', this.#up)
    element.addEventListener('keydown', this.#key)
    element.addEventListener('keyup', this.#keyUp)
    element.addEventListener('focusout', this.#letGo)
    input.addEventListener('input', this.#native)
  }

  readonly stop = (): void => {
    const e = this.#element
    e.removeEventListener('pointerdown', this.#down)
    e.removeEventListener('pointermove', this.#move)
    e.removeEventListener('pointerup', this.#up)
    e.removeEventListener('pointercancel', this.#up)
    e.removeEventListener('keydown', this.#key)
    e.removeEventListener('keyup', this.#keyUp)
    e.removeEventListener('focusout', this.#letGo)
    this.#input.removeEventListener('input', this.#native)
    this.#element.style.cursor = ''
  }

  /** The slide ended or opened again: nothing is held. */
  release(): void {
    this.said.input = 'none'
    this.#finger = -1
    this.#element.style.cursor = ''
  }

  readonly #x = (e: PointerEvent): number => e.clientX - this.#element.getBoundingClientRect().left

  readonly #down = (e: PointerEvent): void => {
    if (e.button !== 0 || this.said.input === 'drag' || !this.#host.usable()) return
    const at = this.#x(e)
    const { left, d } = this.#host.place()
    // Only the thumb starts a slide: a press elsewhere on the track does nothing.
    if (at < left - GRAB || at > left + d + GRAB) return
    const s = this.#host.slide
    this.#host.touched()
    this.said.input = 'drag'
    this.#finger = e.pointerId
    this.#grab = at - s.x.x
    this.said.dragGoal = s.x.x
    this.#trail = [{ x: s.x.x, t: e.timeStamp }]
    // Keeps the slide alive when the finger leaves the track (a scripted pointer cannot be captured).
    try {
      this.#element.setPointerCapture(e.pointerId)
    } catch {
      // A pointer the browser does not know is not captured.
    }
    // As the slider and the switch do: the mousedown that follows would take the focus away again.
    e.preventDefault()
    // Focused by a pointer: no focus ring, as a native press gives none.
    this.#input.focus({ preventScroll: true, focusVisible: false })
    this.#element.style.cursor = 'grabbing'
    this.#host.wake()
  }

  readonly #move = (e: PointerEvent): void => {
    if (this.said.input !== 'drag' || e.pointerId !== this.#finger) return
    const goal = this.#x(e) - this.#grab
    this.said.dragGoal = goal
    this.#trail.push({ x: goal, t: e.timeStamp })
    while (this.#trail.length > 2 && e.timeStamp - (this.#trail[0]?.t ?? 0) > FLICK.window) this.#trail.shift()
    // The end confirms by itself, without waiting for the finger to lift: a touch that ends in a
    // system gesture or outside the window may never send its pointerup.
    if (goal >= this.#host.place().travel) this.#host.commit()
    this.#host.wake()
  }

  /** The forward speed over the last stretch of the drag, px per ms (0 when it was too slow to measure). */
  #speed(e: PointerEvent): number {
    const first = this.#trail[0]
    const span = first === undefined ? 0 : e.timeStamp - first.t
    return first !== undefined && span > 0 && span <= FLICK.window * 2 ? (this.said.dragGoal - first.x) / span : 0
  }

  readonly #up = (e: PointerEvent): void => {
    if (this.said.input !== 'drag' || e.pointerId !== this.#finger) return
    this.#finger = -1
    this.#element.style.cursor = ''
    const way = clamp(this.said.dragGoal, 0, this.#host.place().travel) / this.#host.place().travel
    const speed = this.#speed(e)
    this.#trail = []
    if (e.type === 'pointerup' && (way >= this.#host.threshold() || (way >= FLICK.from && speed >= FLICK.speed)))
      this.#host.commit()
    else this.said.input = 'none'
    this.#host.wake()
  }

  /** Moves the keys' value to `value` (0 to 1): the end confirms, the start lets go. */
  #keys(value: number): void {
    this.said.keyValue = value
    this.said.input = 'keys'
    if (value >= 0.999) this.#host.commit()
    else if (value <= 0.001) this.said.input = 'none'
  }

  readonly #key = (e: KeyboardEvent): void => {
    const k = e.key
    const step = STEPS[k] ?? 0
    const holds = k === ' ' || k === 'Enter'
    if (step === 0 && !holds && k !== 'Home' && k !== 'End') return
    // Not only while it can move: pending or confirmed, the range's own keys would move its value under a thumb that stays.
    e.preventDefault()
    if (!this.#host.usable()) return
    if (this.said.input === 'drag' || (holds && e.repeat)) return
    this.#host.touched()
    const s = this.#host.slide
    if (holds) {
      this.said.input = 'hold'
      s.hold = clamp(s.x.x / this.#host.place().travel)
    } else {
      const base = this.said.input === 'keys' ? this.said.keyValue : 0
      this.#keys(k === 'Home' ? 0 : k === 'End' ? 1 : clamp(base + step))
    }
    this.#host.wake()
  }

  /** The native slider was adjusted by something else than these keys (an assistive technology): the thumb goes there. */
  readonly #native = (): void => {
    if (!this.#host.usable() || this.said.input === 'drag') return
    this.#host.touched()
    this.#keys(clamp(this.#input.valueAsNumber / 100))
    this.#host.wake()
  }

  /** Space or Enter let go, or focus left: the thumb is let go. */
  readonly #letGo = (): void => {
    if (this.said.input !== 'hold' && this.said.input !== 'keys') return
    this.said.input = 'none'
    this.#host.wake()
  }

  readonly #keyUp = (e: KeyboardEvent): void => {
    if (this.said.input === 'hold' && (e.key === ' ' || e.key === 'Enter')) this.#letGo()
  }
}

/*!
 * The behaviour of Liquid Glass UI's RangeSlider (github.com/bilalgursen/liquid-glass, ce60ac1:
 * controls/RangeSlider.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * switch-shader.ts.
 */

/**
 * What a slider hears (slider.ts): a pointer on its track. A press on the thumb picks it up, a
 * press beside it jumps there first, and a drag moves the value by as much as the pointer moved.
 */

import { clamp } from './motion.ts'
import { fractionOf, type SliderState } from './slider-lens.ts'
import { watchProperty } from './switch-input.ts'

/** Where a drag began, the value it found, and whether it has moved. */
type Drag = { id: number; startX: number; startFraction: number; before: string; moved: boolean }

/**
 * The track as a pointer meets it: its length in CSS px, its CSS px per design unit, and the
 * thumb's lens (its centre from the track's start and its half width, in design units).
 */
export type Reach = { length: number; unit: number; thumb: { x: number; hx: number } }

/** The input's range: its min and max as the browser reads them (0 and 100 unless set). */
export function rangeOf(input: HTMLInputElement): { min: number; max: number } {
  const min = input.min === '' ? Number.NaN : Number(input.min)
  const max = input.max === '' ? Number.NaN : Number(input.max)
  return { min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) ? max : 100 }
}

/**
 * Sets the input's value as a user does: through the input's own setter (a framework's tracker of
 * the value, which wraps it on the input, still sees a change), snapped by the browser to the step
 * grid that starts at `min`, and announced with an `input` event when it changed.
 */
function setValue(input: HTMLInputElement, value: string): void {
  const before = input.value
  // The prototype's setter, the input's own window's (an input of another frame has its own).
  const view = input.ownerDocument.defaultView ?? globalThis
  Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value')?.set?.call(input, value)
  if (input.value !== before) input.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * A pointer on the track, as their RangeSlider hears it: one at a time (a second finger changes
 * nothing). A press focuses the input (no focus ring, as a native press gives none) and selects no
 * text. Pressed away from the thumb, the value jumps under the pointer; then a drag moves it by
 * as much as the pointer moves along the track. A touch the page takes for a scroll before it has
 * moved leaves the value as it found it. Each new value is an `input` event, and a `change`
 * follows when the pointer lets go, as a native slider's.
 */
export class SliderGesture {
  readonly #element: HTMLElement
  readonly #input: HTMLInputElement
  readonly #reach: () => Reach
  readonly #state: SliderState
  readonly #wake: () => void
  #drag: Drag | null = null

  /** `reach`: the track as it is now; `state`: the thumb, pressed while a pointer holds it; `wake`: something changed. */
  constructor(element: HTMLElement, input: HTMLInputElement, reach: () => Reach, state: SliderState, wake: () => void) {
    this.#element = element
    this.#input = input
    this.#reach = reach
    this.#state = state
    this.#wake = wake
    element.addEventListener('pointerdown', this.#down)
    element.addEventListener('pointermove', this.#move)
    element.addEventListener('pointerup', this.#up)
    element.addEventListener('pointercancel', this.#up)
    element.addEventListener('lostpointercapture', this.#up)
  }

  readonly stop = (): void => {
    this.#element.removeEventListener('pointerdown', this.#down)
    this.#element.removeEventListener('pointermove', this.#move)
    this.#element.removeEventListener('pointerup', this.#up)
    this.#element.removeEventListener('pointercancel', this.#up)
    this.#element.removeEventListener('lostpointercapture', this.#up)
  }

  readonly #x = (event: PointerEvent): number => event.clientX - this.#element.getBoundingClientRect().left

  /** Sets the value `f` of the way along the track (0 to 1). */
  #set(f: number): void {
    const { min, max } = rangeOf(this.#input)
    setValue(this.#input, String(min + clamp(f) * (max - min)))
  }

  readonly #down = (event: PointerEvent): void => {
    // (:disabled, not .disabled: an input in a disabled fieldset is disabled too.)
    if (this.#input.matches(':disabled') || event.button !== 0 || this.#drag !== null) return
    event.preventDefault()
    // Focused by a pointer: no focus ring, as a native press gives none (a key pressed next brings it).
    this.#input.focus({ preventScroll: true, focusVisible: false })
    try {
      this.#element.setPointerCapture(event.pointerId)
    } catch {
      // A pointer the browser does not know (a script's own event) is not captured.
    }
    const { length, unit, thumb } = this.#reach()
    const x = this.#x(event)
    const before = this.#input.value
    let start = fractionNow(this.#input)
    // Pressed on the track rather than the glass: the value jumps there, then the drag goes from it.
    if (Math.abs(x / unit - thumb.x) > thumb.hx + 8) {
      start = x / length
      this.#set(start)
    }
    this.#drag = { id: event.pointerId, startX: x, startFraction: start, before, moved: false }
    this.#state.pressed = true
    this.#wake()
  }

  readonly #move = (event: PointerEvent): void => {
    const d = this.#drag
    if (d === null || event.pointerId !== d.id) return
    const dx = this.#x(event) - d.startX
    if (Math.abs(dx) > 3) d.moved = true
    this.#set(d.startFraction + dx / this.#reach().length)
  }

  readonly #up = (event: PointerEvent): void => {
    const d = this.#drag
    if (d === null || event.pointerId !== d.id) return
    this.#drag = null
    // A touch the page took for a scroll leaves the value as it found it.
    if (event.type === 'pointercancel' && !d.moved) setValue(this.#input, d.before)
    this.#state.pressed = false
    this.#wake()
    if (this.#input.value !== d.before) this.#input.dispatchEvent(new Event('change', { bubbles: true }))
  }
}

/** How far along its track the input's value is (0 to 1). */
export function fractionNow(input: HTMLInputElement): number {
  const { min, max } = rangeOf(input)
  return fractionOf(input.valueAsNumber, min, max)
}

/**
 * Hears the value set (by the user or a script), the input's `min`, `max` and `step` set,
 * and the element resized. Returns what stops it.
 */
export function watchSlider(
  element: HTMLElement,
  input: HTMLInputElement,
  changed: () => void,
  resized: () => void,
): () => void {
  const off = watchProperty(input, 'value', ['input', 'change'], changed)
  const limits = new MutationObserver(changed)
  limits.observe(input, { attributes: true, attributeFilter: ['min', 'max', 'step', 'value'] })
  const sized = new ResizeObserver(resized)
  sized.observe(element)
  return () => {
    off()
    limits.disconnect()
    sized.disconnect()
  }
}

/** Marks the element as a slider, and returns what puts it back as it was. */
export function remember(element: HTMLElement, size: string, color: string | undefined): () => void {
  // The css tier draws the fill in the colour the glass does.
  const hadColor = element.style.getPropertyValue('--glass-slider-color')
  if (color !== undefined) element.style.setProperty('--glass-slider-color', color)
  const hadSlider = Object.hasOwn(element.dataset, 'glassSlider')
  const hadSize = Object.hasOwn(element.dataset, 'glassSize')
  if (!hadSlider) element.dataset['glassSlider'] = ''
  if (!hadSize) element.dataset['glassSize'] = size
  return () => {
    if (color !== undefined) {
      if (hadColor === '') element.style.removeProperty('--glass-slider-color')
      else element.style.setProperty('--glass-slider-color', hadColor)
    }
    element.style.removeProperty('--glass-slider-fill')
    delete element.dataset['glassTier']
    if (!hadSlider) delete element.dataset['glassSlider']
    if (!hadSize) delete element.dataset['glassSize']
  }
}

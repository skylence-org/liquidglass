/*!
 * The behaviour and drawing of Liquid Glass UI's Switch (github.com/bilalgursen/liquid-glass, ce60ac1:
 * controls/Switch.tsx and the loop, cursor light and pointer light of controls/glass/runtime.ts).
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in switch-shader.ts.
 */

/**
 * What a switch hears (switch.ts): a pointer press on its track (focus, then a toggle once let go),
 * a drag of its knob and a flick, its input's `checked` set by a script, and the theme it is in.
 */

import { clamp } from './motion.ts'
import { FLICK, type SwitchSize, type SwitchState } from './switch-lens.ts'

/** Where a drag began, whether it has moved, and where its pointer has been lately (for a flick). */
type Drag = { id: number; startX: number; startPos: number; moved: boolean; trail: { x: number; t: number }[] }

/**
 * A pointer on the track, as their Switch hears it: one at a time (a second finger changes
 * nothing). A press focuses the input and selects no text; a drag puts the knob under the pointer
 * (`travel`: the knob's travel in CSS px); let go, a press that did not move toggles, a flick goes
 * the way it was flicked, and a drag goes to the nearer side. A pointer the browser takes (a
 * scroll, a system gesture) toggles nothing. The toggle is a click on the input: its click, input
 * and change events, and a listener that cancels the click keeps it as it was.
 */
export class Gesture {
  readonly #element: HTMLElement
  readonly #input: HTMLInputElement
  readonly #state: SwitchState
  readonly #travel: number
  readonly #wake: () => void
  #drag: Drag | null = null

  constructor(element: HTMLElement, input: HTMLInputElement, state: SwitchState, travel: number, wake: () => void) {
    this.#element = element
    this.#input = input
    this.#state = state
    this.#travel = travel
    this.#wake = wake
    element.addEventListener('pointerdown', this.#down)
    element.addEventListener('pointermove', this.#move)
    element.addEventListener('pointerup', this.#up)
    element.addEventListener('pointercancel', this.#up)
    element.addEventListener('lostpointercapture', this.#up)
    element.addEventListener('click', this.#click)
  }

  stop(): void {
    this.#element.removeEventListener('pointerdown', this.#down)
    this.#element.removeEventListener('pointermove', this.#move)
    this.#element.removeEventListener('pointerup', this.#up)
    this.#element.removeEventListener('pointercancel', this.#up)
    this.#element.removeEventListener('lostpointercapture', this.#up)
    this.#element.removeEventListener('click', this.#click)
  }

  readonly #x = (event: PointerEvent): number => event.clientX - this.#element.getBoundingClientRect().left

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
    this.#state.pressed = true
    const x = this.#x(event)
    const trail = [{ x, t: event.timeStamp }]
    this.#drag = { id: event.pointerId, startX: x, startPos: this.#input.checked ? 1 : 0, moved: false, trail }
    this.#wake()
  }

  readonly #move = (event: PointerEvent): void => {
    const d = this.#drag
    if (d === null || event.pointerId !== d.id) return
    const x = this.#x(event)
    d.trail.push({ x, t: event.timeStamp })
    while (d.trail.length > 2 && event.timeStamp - (d.trail[0]?.t ?? 0) > FLICK.window) d.trail.shift()
    const dx = x - d.startX
    if (!d.moved && Math.abs(dx) < 3) return
    d.moved = true
    this.#state.dragPos = clamp(d.startPos + dx / this.#travel)
    this.#wake()
  }

  readonly #up = (event: PointerEvent): void => {
    const d = this.#drag
    if (d !== null && event.pointerId !== d.id) return
    const s = this.#state
    this.#drag = null
    s.pressed = false
    this.#wake()
    if (d === null) return
    const at = s.dragPos
    s.dragPos = null
    // Capture lost before the pointer was let go (the switch moved in the page, its pointer taken):
    // the drag ends where it was, as when the browser takes the pointer.
    if (event.type === 'pointercancel' || event.type === 'lostpointercapture') return
    const first = d.trail[0] ?? { x: d.startX, t: event.timeStamp }
    const span = event.timeStamp - first.t
    const speed = span > 0 && span <= FLICK.window * 2 ? (this.#x(event) - first.x) / span : 0
    const checked = this.#input.checked
    const next = d.moved ? (Math.abs(speed) >= FLICK.speed ? speed > 0 : (at ?? 0) > 0.5) : !checked
    if (next !== checked) this.#input.click()
  }

  // A press on the track toggles through the input (#up): a label around the switch must not toggle it too.
  readonly #click = (event: MouseEvent): void => {
    if (event.target !== this.#input) event.preventDefault()
  }
}

/**
 * The size or shape the element already has of its own (`data-glass-size`, `data-glass-shape`) over the one the options
 * give: glass.css sizes the box by it, so the glass has to be drawn for that box. What it does not know is not taken.
 */
export function ownOf<T extends string>(
  element: HTMLElement,
  name: 'glassSize' | 'glassShape',
  known: readonly T[],
  given: T,
): T {
  const own = element.dataset[name]
  return known.find((value) => value === own) ?? given
}

/**
 * The theme the switch is drawn in: the nearest data-theme, else class="dark" on <html>, else the --glass-scheme its
 * page set around it (its own does not count: glass.css asks with a style query, which sees what is around an element).
 * A read of computed style: for when something changed, not for every frame.
 */
export function themeOf(el: Element): 'light' | 'dark' {
  const scoped = el.closest<HTMLElement>('[data-theme]')?.dataset['theme']
  if (scoped !== undefined && scoped !== '') return scoped === 'dark' ? 'dark' : 'light'
  if (el.ownerDocument.documentElement.classList.contains('dark')) return 'dark'
  const scheme = getComputedStyle(el.parentElement ?? el).getPropertyValue('--glass-scheme')
  return scheme.trim() === 'dark' ? 'dark' : 'light'
}

/**
 * Writes a colour for the css tier, which draws in the one the glass does. Returns what takes it off again: only while
 * it is still this one (a framework may have written another since), and never one that was there already, which is
 * whoever wrote it to take off (React has it in the element's style too).
 */
export function lend(style: CSSStyleDeclaration, name: string, color: string | undefined): () => void {
  const had = style.getPropertyValue(name)
  if (color === undefined || had === color) return () => {}
  style.setProperty(name, color)
  return () => {
    if (style.getPropertyValue(name) !== color) return
    if (had === '') style.removeProperty(name)
    else style.setProperty(name, had)
  }
}

/** Marks the element and the input as a switch, and returns what puts them back as they were. */
export function remember(
  element: HTMLElement,
  input: HTMLInputElement,
  size: SwitchSize,
  color: string | undefined,
): () => void {
  const uncolour = lend(element.style, '--glass-switch-color', color)
  const hadSwitch = Object.hasOwn(element.dataset, 'glassSwitch')
  const hadSize = Object.hasOwn(element.dataset, 'glassSize')
  const hadRole = input.hasAttribute('role')
  if (!hadSwitch) element.dataset['glassSwitch'] = ''
  if (!hadSize) element.dataset['glassSize'] = size
  if (!hadRole) input.setAttribute('role', 'switch')
  return () => {
    uncolour()
    delete element.dataset['glassTier']
    if (!hadSwitch) delete element.dataset['glassSwitch']
    if (!hadSize) delete element.dataset['glassSize']
    if (!hadRole) input.removeAttribute('role')
  }
}

/**
 * Hears `checked` set by a script (a framework's controlled input, a form library), which no event
 * reports, and the input's own clicks and changes. The property is wrapped on this input alone,
 * around whatever it was (React keeps a wrapper of its own there), and put back by what this returns.
 */
export const watchChecked = (input: HTMLInputElement, changed: () => void): (() => void) =>
  watchProperty(input, 'checked', ['click', 'change'], changed)

/**
 * Hears `property` of the input set by a script, which no event reports, and the input's own
 * `events`; a form reset too. As watchChecked, for any property of the input.
 */
export function watchProperty(
  input: HTMLInputElement,
  property: 'checked' | 'value',
  events: string[],
  changed: () => void,
): () => void {
  const own = Object.getOwnPropertyDescriptor(input, property)
  const base = own ?? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, property)
  // Called with the input as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const read = base?.get
  // oxlint-disable-next-line typescript/unbound-method
  const write = base?.set
  for (const type of events) input.addEventListener(type, changed)
  if (read !== undefined && write !== undefined) {
    Object.defineProperty(input, property, {
      configurable: true,
      enumerable: base?.enumerable ?? false,
      get(this: HTMLInputElement): unknown {
        return Reflect.apply(read, this, [])
      },
      set(this: HTMLInputElement, value: unknown) {
        Reflect.apply(write, this, [value])
        changed()
      },
    })
  }
  // A form reset sets the input back after its event: the knob follows on the frame after.
  const later = (): void => {
    input.ownerDocument.defaultView?.setTimeout(changed, 0)
  }
  input.form?.addEventListener('reset', later)
  // The `checked` attribute is the default of a pristine input, and writing it checks the input natively: no event, no setter.
  const view = input.ownerDocument.defaultView
  const attribute =
    property === 'checked' && view !== null
      ? new view.MutationObserver(() => {
          changed()
        })
      : null
  attribute?.observe(input, { attributes: true, attributeFilter: ['checked'] })
  return () => {
    for (const type of events) input.removeEventListener(type, changed)
    attribute?.disconnect()
    input.form?.removeEventListener('reset', later)
    if (own !== undefined) Object.defineProperty(input, property, own)
    else if (read !== undefined) Reflect.deleteProperty(input, property)
  }
}

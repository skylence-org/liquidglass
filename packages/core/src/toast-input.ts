/** What a stack hears: the pointer on it (the timers wait, the pile opens), a swipe, and the keys. */

import { swipeResult, type ToastAlign, type ToastSide } from './toast-model.ts'
import type { ToastCloseReason } from './toast-types.ts'

/** What the stack lets its listeners ask of it. */
export type Controls = {
  side(): ToastSide
  align(): ToastAlign
  /** How many toasts show. */
  count(): number
  open(): boolean
  setExpanded(expanded: boolean): void
  /** The pointer or the keyboard's focus is on the stack (or has left it). */
  hold(by: 'pointer' | 'focus', on: boolean): void
  /** The id of the showing toast this element is in, or of the newest one when it is in none. */
  toastAt(element: EventTarget | null, fallback: boolean): string | undefined
  close(id: string | undefined, reason: ToastCloseReason, exit?: { x: number; y: number }): void
}

const CONTROL = 'button, a, input, textarea, select'
const isElement = (target: EventTarget | null): target is Element => target instanceof Element

/** The pointer and the focus: the timers wait while either is on the stack, and the pile opens when it is pressed or focused. */
export function watchHold(region: HTMLElement, controls: Controls, dragged: () => boolean): () => void {
  const click = (event: MouseEvent): void => {
    if (dragged() || controls.open() || controls.count() < 2) return
    if (isElement(event.target) && event.target.closest(CONTROL) !== null) return
    controls.setExpanded(true)
  }
  const focusin = (event: FocusEvent): void => {
    controls.hold('focus', true)
    if (isElement(event.target) && event.target.matches(':focus-visible') && controls.count() > 1)
      controls.setExpanded(true)
  }
  const focusout = (event: FocusEvent): void => {
    controls.hold('focus', event.relatedTarget instanceof Node && region.contains(event.relatedTarget))
  }
  const enter = (): void => {
    controls.hold('pointer', true)
  }
  const leave = (): void => {
    controls.hold('pointer', false)
  }
  region.addEventListener('click', click)
  region.addEventListener('focusin', focusin)
  region.addEventListener('focusout', focusout)
  region.addEventListener('pointerenter', enter)
  region.addEventListener('pointerleave', leave)
  return () => {
    region.removeEventListener('click', click)
    region.removeEventListener('focusin', focusin)
    region.removeEventListener('focusout', focusout)
    region.removeEventListener('pointerenter', enter)
    region.removeEventListener('pointerleave', leave)
  }
}

/** Escape folds an open list, or dismisses the toast it is pressed in; the shortcut puts the focus in the stack. */
export function watchKeys(region: HTMLElement, controls: Controls, shortcut: () => string | null): () => void {
  const doc = region.ownerDocument
  const escape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    if (controls.open() && controls.count() > 1) controls.setExpanded(false)
    else controls.close(controls.toastAt(event.target, true), 'dismiss')
  }
  const focus = (event: KeyboardEvent): void => {
    const key = shortcut()
    if (key === null || event.key !== key || controls.count() === 0) return
    event.preventDefault()
    region.focus()
  }
  region.addEventListener('keydown', escape)
  doc.addEventListener('keydown', focus)
  return () => {
    region.removeEventListener('keydown', escape)
    doc.removeEventListener('keydown', focus)
  }
}

/** The toast goes where the pointer does. */
function follow(element: HTMLElement, pointer: number, dx: number, dy: number): void {
  if (element.dataset['swiping'] === undefined) {
    element.dataset['swiping'] = ''
    // A pointer that is already gone cannot be captured: the toast still follows it as it moves.
    try {
      element.setPointerCapture(pointer)
    } catch {
      // (Nothing to hold.)
    }
  }
  element.style.setProperty('--glass-toast-swipe-x', `${dx}px`)
  element.style.setProperty('--glass-toast-swipe-y', `${dy}px`)
}

const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const

type Drag = { id: string; element: HTMLElement; x: number; y: number; at: number; pointer: number }

/**
 * A toast follows the pointer (`--glass-toast-swipe-x` / `-y`) once it has moved 6 px, and goes
 * the way it was thrown (swipeResult) or comes back. `dragged` is true from the first of those
 * moves until the click that ends the drag has gone by.
 */
export function watchSwipe(region: HTMLElement, controls: Controls): { stop: () => void; dragged: () => boolean } {
  let drag: Drag | null = null
  let moved = false
  const down = (event: PointerEvent): void => {
    if (event.button !== 0 || !isElement(event.target) || event.target.closest(CONTROL) !== null) return
    const element = event.target.closest<HTMLElement>('[data-glass-toast]')
    const id = controls.toastAt(element, false)
    if (element === null || id === undefined) return
    moved = false
    drag = { id, element, x: event.clientX, y: event.clientY, at: event.timeStamp, pointer: event.pointerId }
  }
  const move = (event: PointerEvent): void => {
    if (drag === null || drag.pointer !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!moved && Math.hypot(dx, dy) < 6) return
    moved = true
    follow(drag.element, event.pointerId, dx, dy)
  }
  const up = (event: PointerEvent): void => {
    if (drag === null || drag.pointer !== event.pointerId) return
    const { id, element, x, y, at } = drag
    drag = null
    delete element.dataset['swiping']
    if (!moved) return
    const cancelled = event.type === 'pointercancel'
    const exit = cancelled
      ? null
      : swipeResult(event.clientX - x, event.clientY - y, event.timeStamp - at, controls.side(), controls.align())
    if (exit === null) for (const axis of ['x', 'y']) element.style.removeProperty(`--glass-toast-swipe-${axis}`)
    else controls.close(id, 'swipe', exit)
    // (The click that ends a drag must not open the pile.)
    setTimeout(() => {
      moved = false
    }, 0)
  }
  const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up }
  for (const type of types) region.addEventListener(type, listeners[type])
  return {
    dragged: () => moved,
    stop: () => {
      for (const type of types) region.removeEventListener(type, listeners[type])
    },
  }
}

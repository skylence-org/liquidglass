/*!
 * Ported from Liquid Glass UI's GlassLayer and engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the pointer and the keys do to interactive glass, heard as Liquid Glass UI hears them for
 * its buttons. On the glass itself: a mouse over it is a hover, a pointer down on it a press (both
 * end when the pointer leaves it). On the page: a press with the main button lights the innermost
 * glass under it where it lands (the flash, held until that pointer is up), and the glass the held
 * pointer is on takes the light under a press, until it is up; Space or Enter does both at the
 * centre of the glass in the focused element. The press also holds the innermost glass under it
 * that can be pulled (pull.ts), which is then pressed and follows that pointer over the whole page
 * until it is up (not under reduced motion). The mouse anywhere over the page brings the cursor
 * light in. A surface (card glass) takes the light under a press alone.
 */

import type { FrameLoop } from './frames.ts'
import type { Motion } from './motion.ts'
import type { OwnMotion } from './own-motion.ts'
import type { Pull } from './pull.ts'

/**
 * An interactive glass: its element, its state, its pull (null: it is not pulled), what asks for
 * its next frame, and what hears a hover come or go (its colours may change with it).
 */
export type Pressable = {
  element: HTMLElement
  motion: Motion
  pull: Pull | null
  wake: () => void
  hovered?: () => void
  /** A surface (card glass): it takes the light under a press, and answers nothing else. */
  surface?: boolean
  /** Surfaces whose rim leans to the mouse (pose.ts): badge glass, with a room of its own, and a field (`leans`: theirs takes the cursor light). */
  badge?: boolean
  leans?: boolean
  /** It moves itself (a tab bar): it neither swells nor takes the light under a press, and flashes less than a button. */
  own?: OwnMotion | undefined
}

/** Glass that a hover or a press leaves alone. */
const OFF = ':disabled, [aria-disabled="true"]'
/** Glass that a press does not light. */
const UNLIT = ':disabled, [data-disabled], [aria-disabled="true"]'

const pages = new WeakMap<Document, PageInput>()

/** Glass that a popup has grown out of, and how many have: while one is open, a pointer neither swells nor pulls it. */
const anchors = new WeakMap<Element, number>()

/** Whether the glass on `element` is held still (`holdStill`). */
export const heldStill = (element: Element): boolean => anchors.has(element)

/**
 * Holds the glass on `element` still, or lets it go: the trigger of an open popup stays as it is laid out, as the
 * original's does (glass-popup.tsx, stepSwell). Its lights still answer a press.
 */
export function holdStill(element: Element, still: boolean): void {
  const open = (anchors.get(element) ?? 0) + (still ? 1 : -1)
  if (open > 0) anchors.set(element, open)
  else anchors.delete(element)
  for (const glass of pages.get(element.ownerDocument)?.glasses ?? []) if (glass.element === element) glass.wake()
}

/** Makes the glass answer the pointer and the keys. Returns what stops it. */
export function interact(glass: Pressable, loop: FrameLoop): () => void {
  const doc = glass.element.ownerDocument
  let page = pages.get(doc)
  if (page === undefined) {
    page = new PageInput(doc, loop)
    pages.set(doc, page)
  }
  const input = page
  input.glasses.add(glass)
  const stop = glass.surface === true ? (): void => {} : listenGlass(glass)
  return () => {
    stop()
    input.glasses.delete(glass)
    if (input.glasses.size > 0) return
    input.stop()
    pages.delete(doc)
  }
}

/**
 * The held pointer on this glass, from its centre on screen (`centre`), while it is over the glass
 * and not over other interactive glass inside it; null otherwise.
 */
export function pressOn(glass: Pressable, centre: { x: number; y: number }): { dx: number; dy: number } | null {
  const page = pages.get(glass.element.ownerDocument)
  if (page === undefined || page.beam.id === -1) return null
  const { over, x, y } = page.beam
  if (!(over instanceof Node) || !glass.element.contains(over) || glass.element.matches(UNLIT)) return null
  for (const other of page.glasses) {
    if (other !== glass && glass.element.contains(other.element) && other.element.contains(over)) return null
  }
  return { dx: x - centre.x, dy: y - centre.y }
}

/** The hover and the press of one glass. */
function listenGlass({ element, motion, wake, hovered }: Pressable): () => void {
  const up = (): void => {
    motion.pressed = false
    wake()
  }
  const leave = (): void => {
    motion.pressed = false
    motion.hovered = false
    hovered?.()
    wake()
  }
  const offs = [
    on(element, 'pointerdown', () => {
      if (element.matches(OFF)) return
      motion.pressed = true
      wake()
    }),
    on(element, 'pointerup', up),
    on(element, 'pointercancel', up),
    on(element, 'pointerenter', (event) => {
      if (event.pointerType !== 'mouse' || element.matches(OFF)) return
      motion.hovered = true
      hovered?.()
      wake()
    }),
    on(element, 'pointerleave', leave),
  ]
  // A button its own click disables (one that starts something and waits for it) may hear no
  // pointerleave while the pointer stays on it: it lets go of the hover and the press itself.
  const disabled = new MutationObserver(() => {
    if (element.matches(OFF)) leave()
  })
  disabled.observe(element, { attributes: true, attributeFilter: ['disabled', 'aria-disabled'] })
  return () => {
    disabled.disconnect()
    for (const off of offs) off()
  }
}

/** The pointer and the keys over the whole page, for every interactive glass on it. */
class PageInput {
  readonly glasses = new Set<Pressable>()
  /** The pointer held down, for the light under a press: where it is, what it is over, its id (-1: none). */
  readonly beam: { x: number; y: number; over: EventTarget | null; id: number } = { x: 0, y: 0, over: null, id: -1 }
  readonly #doc: Document
  readonly #loop: FrameLoop
  readonly #offs: (() => void)[]

  constructor(doc: Document, loop: FrameLoop) {
    this.#doc = doc
    this.#loop = loop
    const win = doc.defaultView
    const options = { capture: true, passive: true }
    this.#offs = [
      on(doc.documentElement, 'pointerleave', this.#leave),
      ...(win === null
        ? []
        : [
            onWindow(win, 'pointermove', this.#move, options),
            onWindow(win, 'pointerdown', this.#down, options),
            onWindow(win, 'pointerup', this.#up, options),
            onWindow(win, 'pointercancel', this.#up, options),
            onWindow(win, 'keydown', this.#key, options),
            onWindow(win, 'keyup', this.#key, options),
            onWindow(win, 'focusout', this.#blur, options),
          ]),
    ]
  }

  stop(): void {
    for (const off of this.#offs) off()
  }

  #wakeAll(): void {
    for (const glass of this.glasses) glass.wake()
  }

  readonly #move = (event: PointerEvent): void => {
    const { cursor } = this.#loop
    if (event.pointerType === 'mouse') {
      cursor.x = event.clientX
      cursor.y = event.clientY
      cursor.active = true
      this.#loop.moved()
    }
    for (const glass of this.glasses) {
      if (glass.pull?.move(event.pointerId, event.clientX, event.clientY) === true) glass.wake()
    }
    if (event.pointerId !== this.beam.id) return
    this.beam.x = event.clientX
    this.beam.y = event.clientY
    this.beam.over = event.target
    this.#loop.moved()
  }

  readonly #leave = (): void => {
    this.#loop.cursor.active = false
    this.#loop.moved()
  }

  /**
   * A press with the main button: the light under it starts, the innermost glass under it flashes
   * where it lands, and the innermost one that can be pulled is held.
   */
  readonly #down = (event: PointerEvent): void => {
    if (event.button !== 0) return
    Object.assign(this.beam, { x: event.clientX, y: event.clientY, over: event.target, id: event.pointerId })
    this.#loop.moved()
    this.#hold(event)
    const hit = innermost(this.glasses, event.target)
    if (hit === null) return
    const rect = hit.element.getBoundingClientRect()
    const box = {
      halfWidth: rect.width / 2,
      halfHeight: rect.height / 2,
      width: hit.element.offsetWidth,
      height: hit.element.offsetHeight,
    }
    const x = event.clientX - (rect.left + rect.width / 2)
    const y = event.clientY - (rect.top + rect.height / 2)
    if (hit.surface !== true) hit.motion.flashAt(x, y, box, event.pointerId, hit.own?.flash)
    hit.wake()
  }

  /** The innermost glass under the press that can be pulled is held by it, unless a pointer holds it already. */
  #hold(event: PointerEvent): void {
    if (this.#loop.still || !(event.target instanceof Node)) return
    let held: Pressable | null = null
    for (const glass of this.glasses) {
      if (glass.pull === null || !glass.element.contains(event.target) || glass.element.matches(UNLIT)) continue
      if (glass.pull.by !== null) return
      if (held === null || held.element.contains(glass.element)) held = glass
    }
    if (held === null || held.pull === null || anchors.has(held.element)) return
    held.pull.hold(held.element, { id: event.pointerId, x: event.clientX, y: event.clientY })
    held.motion.held = true
    held.wake()
  }

  readonly #up = (event: PointerEvent): void => {
    if (event.pointerId === this.beam.id) {
      this.beam.id = -1
      for (const glass of this.glasses) glass.motion.light.press = false
      this.#loop.moved()
    }
    for (const glass of this.glasses) {
      glass.motion.release(event.pointerId)
      if (glass.pull?.release(event.pointerId) === true) glass.motion.held = false
    }
    this.#wakeAll()
  }

  /** Space or Enter: the glass in the focused element flashes at its centre and lights up while the key is down. */
  readonly #key = (event: KeyboardEvent): void => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    if (event.type === 'keyup') {
      this.#blur()
      return
    }
    if (event.repeat) return
    const focused = this.#doc.activeElement
    for (const { element, motion, surface } of this.glasses) {
      if (surface === true || focused === null || !focused.contains(element) || element.matches(UNLIT)) {
        motion.light.key = false
        continue
      }
      motion.flashAt(
        0,
        0,
        { halfWidth: 0, halfHeight: 0, width: element.offsetWidth, height: element.offsetHeight },
        -1,
      )
      motion.lightKey()
    }
    this.#wakeAll()
  }

  /** Keys are up, or focus has gone: what they held lets go. */
  readonly #blur = (): void => {
    for (const glass of this.glasses) glass.motion.releaseKeys()
    this.#wakeAll()
  }
}

/** The innermost glass that `target` is in and a press lights. */
function innermost(glasses: Set<Pressable>, target: EventTarget | null): Pressable | null {
  if (!(target instanceof Node)) return null
  let hit: Pressable | null = null
  for (const glass of glasses) {
    if (!glass.element.contains(target) || glass.element.matches(UNLIT)) continue
    if (hit === null || hit.element.contains(glass.element)) hit = glass
  }
  return hit
}

function on<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  listener: (event: HTMLElementEventMap[K]) => void,
  options?: AddEventListenerOptions,
): () => void {
  target.addEventListener(type, listener, options)
  return () => {
    target.removeEventListener(type, listener, options)
  }
}

function onWindow<K extends keyof WindowEventMap>(
  target: Window,
  type: K,
  listener: (event: WindowEventMap[K]) => void,
  options?: AddEventListenerOptions,
): () => void {
  target.addEventListener(type, listener, options)
  return () => {
    target.removeEventListener(type, listener, options)
  }
}

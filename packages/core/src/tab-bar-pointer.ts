/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/**
 * The pointer on a tab bar: a press on a tab lifts the selection there, a drag takes it along, and the release chooses the
 * tab under it. The pointer is not captured: the bar listens on the window for the one that holds it, and only then.
 */

import type { Point } from './tab-bar-motion.ts'

/** What a press does to the bar. */
export type Pressed = {
  /** A press at this point of the screen: from where points are measured while it is held, or null where nothing takes it. */
  press(at: Point): Point | null
  move(to: Point): void
  /** The pointer is up; `chose`: it was let go, not taken away. True where that was a choice. */
  release(chose: boolean): boolean
}

/** The browser's own click after a press of ours comes within this long (ms). */
const CLICK = 500

/** Listens on `root`. Returns what stops it. */
export function listenBar(root: HTMLElement, win: Window, bar: Pressed): () => void {
  const pointer = new BarPointer(root, win, bar)
  root.addEventListener('pointerdown', pointer.down)
  root.addEventListener('click', pointer.click, { capture: true })
  root.addEventListener('dragstart', pointer.dragged)
  // On the window: Tab is pressed before the bar has the focus.
  win.addEventListener('keydown', pointer.keyed, { capture: true })
  return () => {
    pointer.letGo()
    pointer.keyed()
    root.removeEventListener('pointerdown', pointer.down)
    root.removeEventListener('click', pointer.click, { capture: true })
    root.removeEventListener('dragstart', pointer.dragged)
    win.removeEventListener('keydown', pointer.keyed, { capture: true })
  }
}

class BarPointer {
  readonly #root: HTMLElement
  readonly #win: Window
  readonly #bar: Pressed
  /** The one pointer that holds the bar (-1: none), and where its points are measured from. */
  #finger = -1
  #from: Point = { x: 0, y: 0 }
  #chosenAt = -Infinity

  constructor(root: HTMLElement, win: Window, bar: Pressed) {
    this.#root = root
    this.#win = win
    this.#bar = bar
  }

  readonly down = (e: PointerEvent): void => {
    // The tab is focused as the finger lifts, before the browser knows it was a finger: the ring is for the keyboard.
    this.#root.dataset['glassPointed'] = ''
    if (e.button !== 0 || this.#finger !== -1) return
    const corner = this.#bar.press({ x: e.clientX, y: e.clientY })
    if (corner === null) return
    this.#from = corner
    this.#finger = e.pointerId
    this.#win.addEventListener('pointermove', this.#move, { passive: true })
    this.#win.addEventListener('pointerup', this.#up)
    this.#win.addEventListener('pointercancel', this.#up)
  }

  readonly #move = (e: PointerEvent): void => {
    if (e.pointerId === this.#finger) this.#bar.move({ x: e.clientX - this.#from.x, y: e.clientY - this.#from.y })
  }

  readonly #up = (e: PointerEvent): void => {
    if (e.pointerId !== this.#finger) return
    this.letGo()
    if (this.#bar.release(e.type === 'pointerup')) this.#chosenAt = this.#win.performance.now()
  }

  letGo(): void {
    this.#finger = -1
    this.#win.removeEventListener('pointermove', this.#move)
    this.#win.removeEventListener('pointerup', this.#up)
    this.#win.removeEventListener('pointercancel', this.#up)
  }

  /** The release has chosen: the click the browser makes of the same press is not a second choice. */
  readonly click = (e: MouseEvent): void => {
    if (!e.isTrusted || e.detail === 0 || this.#win.performance.now() - this.#chosenAt > CLICK) return
    e.preventDefault()
    e.stopPropagation()
  }

  readonly keyed = (): void => {
    if ('glassPointed' in this.#root.dataset) delete this.#root.dataset['glassPointed']
  }

  readonly dragged = (e: DragEvent): void => {
    if (this.#finger !== -1) e.preventDefault()
  }
}

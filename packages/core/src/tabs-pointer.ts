/*!
 * Ported from Liquid Glass UI's GlassLens (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-lens.tsx, the press, drag and release). MIT License, Copyright (c) 2026 Bilal Abdullah
 * Gürşen; full notice in glass-shader.ts.
 */

/**
 * The pointer on a tab list: a press opens the lens where it lands, a press held on another tab (or
 * dragged) has glass appear under it, a drag moves the lens, and the release chooses. The pointer is
 * not captured: a tap still clicks the tab, and the click is what chooses.
 */

import { nearest } from './tabs-hit.ts'
import { GRACE, HOLD } from './tabs-lens.ts'
import type { Session } from './tabs-session.ts'

const TAB = '[role="tab"]'
const OFF = ':disabled, [aria-disabled="true"], [data-disabled]'

/** Listens on `session.host.root` (and the window, while a press is held). Returns what stops it. */
export function listenPointer(session: Session): () => void {
  const pointer = new Pointer(session)
  const { root } = session.host
  const keyed = (): void => {
    session.byKey = true
  }
  const dragged = (event: DragEvent): void => {
    if (pointer.held) event.preventDefault()
  }
  root.addEventListener('pointerdown', pointer.down)
  root.addEventListener('keydown', keyed, { capture: true })
  root.addEventListener('dragstart', dragged)
  return () => {
    pointer.stop()
    root.removeEventListener('pointerdown', pointer.down)
    root.removeEventListener('keydown', keyed, { capture: true })
    root.removeEventListener('dragstart', dragged)
  }
}

class Pointer {
  readonly #session: Session
  readonly #root: HTMLElement
  /** The one pointer a press follows: a second finger on the tabs changes nothing. */
  #finger = -1
  #moved = false
  #downX = 0
  #downY = 0
  #hold = 0
  #grace = 0

  constructor(session: Session) {
    this.#session = session
    this.#root = session.host.root
  }

  get held(): boolean {
    return this.#finger !== -1
  }

  /** Nothing is held, and no timer is left. */
  stop(): void {
    clearTimeout(this.#hold)
    clearTimeout(this.#grace)
    this.#finger = -1
    this.#ignore()
  }

  #ignore(): void {
    removeEventListener('pointermove', this.#move)
    removeEventListener('pointerup', this.#up)
    removeEventListener('pointercancel', this.#up)
  }

  readonly #localX = (e: PointerEvent): number => e.clientX - this.#root.getBoundingClientRect().left
  readonly #localY = (e: PointerEvent): number => e.clientY - this.#root.getBoundingClientRect().top

  /** A press on a tab other than the selected one is held long enough: glass appears under it. */
  readonly #appear = (): void => {
    this.#hold = 0
    const s = this.#session
    s.appear(s.dragX ?? this.#downX, s.dragY ?? this.#downY)
  }

  readonly down = (e: PointerEvent): void => {
    const s = this.#session
    s.byKey = false
    if (e.button !== 0 || this.held || s.host.still() || s.target === null || !s.visible) return
    const tab = e.target instanceof Element ? e.target.closest(TAB) : null
    // (A tab that cannot be chosen opens no lens: theirs opens one on the selection.)
    if (tab === null || !this.#root.contains(tab) || tab.matches(OFF)) return
    clearTimeout(this.#hold)
    clearTimeout(this.#grace)
    // A new press ends glass that was on its way out.
    if (s.leaving) s.stop()
    s.pressed = true
    this.#finger = e.pointerId
    this.#moved = false
    this.#downX = this.#localX(e)
    this.#downY = this.#localY(e)
    // The glass opens where the press lands. On the selected tab the lens opens in place, at once.
    // On another, a quick click sends the lens travelling as ever; held (HOLD) or dragged, the
    // press has glass appear under it.
    if (!s.active && tab.getAttribute('aria-selected') !== 'true') this.#hold = window.setTimeout(this.#appear, HOLD)
    else s.start()
    addEventListener('pointermove', this.#move)
    addEventListener('pointerup', this.#up)
    addEventListener('pointercancel', this.#up)
    s.host.wake()
  }

  readonly #move = (e: PointerEvent): void => {
    if (e.pointerId !== this.#finger) return
    const s = this.#session
    const x = this.#localX(e)
    const y = this.#localY(e)
    if (!this.#moved && Math.abs(s.vertical ? y - this.#downY : x - this.#downX) < 4) return
    this.#moved = true
    if (s.vertical) s.dragY = y
    else s.dragX = x
    // Dragged before it was held long enough: the glass appears now.
    if (this.#hold !== 0) {
      clearTimeout(this.#hold)
      this.#appear()
    }
    s.host.wake()
  }

  readonly #up = (e: PointerEvent): void => {
    if (e.pointerId !== this.#finger) return
    const s = this.#session
    this.#finger = -1
    this.#ignore()
    clearTimeout(this.#hold)
    this.#hold = 0
    s.pressed = false
    if (this.#moved && (s.dragX !== null || s.dragY !== null) && e.type === 'pointerup') this.#drop()
    // Let go where it appeared: the click that follows chooses the tab. A press that is cancelled,
    // or one no click follows, chooses nothing.
    if (s.apart) {
      if (e.type === 'pointercancel') s.leave()
      else {
        this.#grace = window.setTimeout(() => {
          s.leave()
        }, GRACE)
      }
    }
    s.dragX = s.dragY = null
    s.host.wake()
  }

  /** A drag ends over a tab: it is chosen, unless it is the selected one, where the glass settles. */
  #drop(): void {
    const s = this.#session
    const near = nearest(s.host.options(), s.dragX ?? s.state.x.x, s.dragY ?? s.state.y.x, s.vertical)
    if (near !== null && near.el.getAttribute('aria-selected') !== 'true') near.el.click()
    else s.apart = false
  }
}

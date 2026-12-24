/*!
 * After glass-popup.tsx of Liquid Glass UI (github.com/bilalgursen/liquid-glass, 1517fee: `opening: 'grow'`). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/** A menu's opening: the button's glass grows into the menu and shrinks back (popup-grow.ts), one shape that both canvases draw. */

import type { Part, Seen } from './guest.ts'
import { carry, layContent, putDown } from './popup-carry.ts'
import { MENU, Grow, smooth } from './popup-grow.ts'
import type { Motion, Opening } from './popup-motion.ts'
import { bodyOf, boxOf, buttonPart, popupPart, restPart, type Frame } from './popup-parts.ts'
import type { Cursor } from './pose.ts'
import type { GlassTempo } from './tempo.ts'

export const grows: Opening = (button, popup) => new Growing(button, popup)

class Growing implements Motion {
  readonly name = 'grow'
  readonly #button: HTMLElement
  readonly #popup: HTMLElement
  readonly #grow = new Grow()
  /** The height the glass is shaded for: the button's, for as long as the popup is out. */
  #height: number
  #frame: Frame | null = null
  /** The light of the press is still on the glass. */
  #lit = false

  constructor(button: HTMLElement, popup: HTMLElement) {
    this.#button = button
    this.#popup = popup
    this.#height = button.offsetHeight
  }

  start(): void {
    layContent(this.#popup)
  }

  step(dt: number, open: boolean, tempo: GlassTempo): boolean {
    const moving = this.#grow.step(dt, open, tempo)
    return moving || (open && this.#lit)
  }

  jump(open: boolean): void {
    this.#grow.jump(open)
  }

  lay(button: Seen, popup: Seen, drawn: boolean): void {
    const body = bodyOf(button)
    this.#height = button.look.height * button.swell
    this.#lit = button.look.pose?.glow !== undefined
    const { at } = this.#grow
    const box = boxOf(popup)
    const card = smooth(0, MENU.frost, at)
    this.#frame = {
      button,
      body,
      popup: box,
      shape: this.#grow.shape(body, box, popup.look.radius),
      at,
      card,
      end: popup.look.card,
      height: this.#height,
      whole: drawn && card === 1 && at >= MENU.label.until,
    }
    carry(this.#button, this.#popup, this.#frame, this.#grow.content)
  }

  button(own: Seen, cursor: Cursor, drawn: boolean): Part | null {
    return this.#frame === null ? null : buttonPart(own, this.#frame, cursor, drawn)
  }

  popup(own: Seen, cursor: Cursor): Part {
    return this.#frame === null ? this.popupAtRest(own, cursor) : popupPart(own, this.#frame, cursor)
  }

  /** (Its glass is the menu's now.) */
  buttonAtRest(): null {
    return null
  }

  popupAtRest(own: Seen, cursor: Cursor): Part {
    return restPart(own, this.#height, cursor)
  }

  end(open: boolean): void {
    this.#frame = null
    putDown(this.#button, this.#popup)
    if (open) this.#button.dataset['glassCovered'] = ''
  }
}

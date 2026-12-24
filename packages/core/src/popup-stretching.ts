/*!
 * After glass-popup.tsx of Liquid Glass UI (github.com/bilalgursen/liquid-glass, 1517fee: `opening: 'stretch'`). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The opening of a list (a select's, a dropdown menu's): it swells out of its button and holds on by a neck that thins and
 * snaps (popup-stretch.ts). Its options come in one after another by CSS alone, on the time the springs take (glass.css,
 * `data-glass-rise`), so no frame of this touches them.
 */

import type { Part, Seen } from './guest.ts'
import { bridgeButton, bridgePopup, type Bridge } from './popup-bridge.ts'
import { PopupLight } from './popup-light.ts'
import type { Motion, Opening } from './popup-motion.ts'
import { bodyOf, boxOf, restPart } from './popup-parts.ts'
import { apart, optionsIn, Stretch } from './popup-stretch.ts'
import type { Cursor } from './pose.ts'
import type { GlassTempo } from './tempo.ts'

const OPTIONS = '[data-glass-select-option], [data-glass-select-label], [data-glass-menu] > :not([data-glass-canvas])'
/** What lights the list where it is pressed. */
const CHOICES =
  '[data-glass-select-option], [data-glass-menu-item], [data-glass-menu-checkbox-item], [data-glass-menu-radio-item]'
const SWAY = ['--glass-sway', '--glass-sway-x', '--glass-sway-y']
const SHADOW = ['--glass-grown-inset', '--glass-grown-radius', '--glass-grown-shadow']

export const stretches: Opening = (button, popup, stir) => new Stretching(button, popup, stir)

/** (Written only when it changes: each write has the page work out the element's style again.) */
function set(element: HTMLElement, name: string, value: string): void {
  if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value)
}

class Stretching implements Motion {
  readonly name = 'stretch'
  readonly #button: HTMLElement
  readonly #popup: HTMLElement
  readonly #stir: () => void
  readonly #stretch = new Stretch()
  readonly #light = new PopupLight()
  #height: number
  #all = 0
  #taken = false
  #frame: Bridge | null = null

  constructor(button: HTMLElement, popup: HTMLElement, stir: () => void) {
    this.#button = button
    this.#popup = popup
    this.#stir = stir
    this.#height = button.offsetHeight
    popup.addEventListener('pointerdown', this.#choose)
  }

  start(open: boolean): void {
    if (!open) return
    // (Turned round half way: its light and its options are on their way already.)
    this.#taken = this.#stretch.at > 0
    const options = this.#popup.querySelectorAll<HTMLElement>(OPTIONS)
    this.#all = optionsIn(options.length)
    if (this.#taken || !Object.hasOwn(this.#popup.dataset, 'glassMenu')) return
    options.forEach((option, place) => {
      option.style.setProperty('--glass-i', String(place))
    })
    this.#popup.dataset['glassRise'] = ''
  }

  step(dt: number, open: boolean, tempo: GlassTempo): boolean {
    const moving = this.#stretch.step(dt, open, tempo, this.#all)
    // (An item that is added later is just there.)
    if (this.#stretch.shown >= this.#all) this.#risen()
    return this.#light.step(dt, open, this.#stretch.at) && (open || moving) ? true : moving
  }

  jump(open: boolean): void {
    this.#risen()
    this.#stretch.jump(open, this.#all)
    this.#light.out()
  }

  lay(button: Seen, popup: Seen): void {
    const box = boxOf(button)
    const body = bodyOf(button)
    this.#height = button.look.height * button.swell
    if (!this.#taken) {
      this.#taken = true
      this.#light.take(button.look.pose?.glow, body.cx, body.cy, this.#height, box.width / box.height)
    }
    const { at } = this.#stretch
    const shape = this.#stretch.shape(body, box, boxOf(popup), popup.look.radius)
    this.#frame = {
      button,
      undo: body.undo,
      shape,
      at,
      end: popup.look.card,
      height: this.#height,
      parted: shape.card > 0 && !shape.joined,
      light: this.#light.seen(shape.list, at, this.#height),
      pressed: this.#light.isNew(button.look.pose?.glow),
    }
    this.#carry(this.#frame, boxOf(popup), box)
  }

  button(own: Seen, cursor: Cursor, drawn: boolean): Part | null {
    return this.#frame === null ? this.buttonAtRest(own, cursor) : bridgeButton(own, this.#frame, cursor, drawn)
  }

  popup(own: Seen, cursor: Cursor): Part {
    return this.#frame === null ? this.popupAtRest(own, cursor) : bridgePopup(own, this.#frame, cursor)
  }

  /** (The button is a button beside its list, in the glass it had as they parted.) */
  buttonAtRest(own: Seen, cursor: Cursor): Part {
    const body = bodyOf(own)
    const pressed = this.#light.isNew(own.look.pose?.glow)
    const { undo } = body
    const shape = apart(body)
    const height = this.#height
    return bridgeButton(
      own,
      { button: own, undo, shape, at: 1, end: undefined, height, parted: true, light: null, pressed },
      cursor,
      true,
    )
  }

  popupAtRest(own: Seen, cursor: Cursor): Part {
    return restPart(own, this.#height, cursor)
  }

  end(): void {
    this.#frame = null
    delete this.#button.dataset['glassSwaying']
    for (const name of SWAY) this.#button.style.removeProperty(name)
    for (const name of SHADOW) this.#popup.style.removeProperty(name)
  }

  #risen(): void {
    if (!Object.hasOwn(this.#popup.dataset, 'glassMenu')) return
    delete this.#popup.dataset['glassRise']
  }

  destroy(): void {
    this.#risen()
    for (const item of this.#popup.children) if (item instanceof HTMLElement) item.style.removeProperty('--glass-i')
    this.#popup.removeEventListener('pointerdown', this.#choose)
  }

  /** The button's label takes the sag and the squash of its glass, and the popup's shadow has the shape of the list. */
  #carry(
    { shape: { body, squash, list, out } }: Bridge,
    popup: { left: number; top: number; width: number; height: number },
    button: typeof popup,
  ): void {
    this.#button.dataset['glassSwaying'] = ''
    set(this.#button, '--glass-sway', `${(body.cy - button.top - button.height / 2).toFixed(2)}px`)
    set(this.#button, '--glass-sway-x', (1 + squash[0] / (button.width / 2)).toFixed(4))
    set(this.#button, '--glass-sway-y', (1 + squash[1] / (button.height / 2)).toFixed(4))
    const [left, top] = [list.cx - list.hx - popup.left, list.cy - list.hy - popup.top]
    const inset = [top, popup.width - left - 2 * list.hx, popup.height - top - 2 * list.hy, left]
    set(this.#popup, '--glass-grown-inset', inset.map((v) => `${v.toFixed(1)}px`).join(' '))
    set(this.#popup, '--glass-grown-radius', `${list.r.toFixed(1)}px`)
    set(this.#popup, '--glass-grown-shadow', out.toFixed(3))
  }

  /** A choice lights the list where it is pressed, and the light leaves with the list. */
  readonly #choose = (event: PointerEvent): void => {
    const choice = event.target instanceof Element ? event.target.closest<HTMLElement>(CHOICES) : null
    if (event.button > 0 || choice === null || choice.matches('[data-disabled], [aria-disabled="true"]')) return
    this.#light.choose(event.clientX, event.clientY)
    this.#stir()
  }
}

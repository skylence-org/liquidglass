/*!
 * After glass-popup.tsx of Liquid Glass UI (github.com/bilalgursen/liquid-glass, 1517fee: `opening: 'morph'`). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The opening of a popover, and of a dropdown menu that lies over its button: the button itself becomes the surface
 * (popup-morph.ts). The popup's canvas lies over the button and draws both from its first frame, so the button's own rests.
 */

import { hostOn, type Part, type Seen } from './guest.ts'
import { alone, melted, type Bridge } from './popup-bridge.ts'
import { castShadow, layContent, placeContent, putDown, softContent } from './popup-carry.ts'
import { smooth, type Box } from './popup-grow.ts'
import { PopupLight, type Lit } from './popup-light.ts'
import { MORPH, Morph, ride, type Morphed } from './popup-morph.ts'
import type { Motion, Opening } from './popup-motion.ts'
import { bodyOf, boxOf, popupCanvas, restPart } from './popup-parts.ts'
import type { Cursor } from './pose.ts'
import type { GlassTempo } from './tempo.ts'

/** `from`: which way the surface comes into its place, the button thrown the other way. */
export const morphs =
  (from: 'top' | 'bottom'): Opening =>
  (button, popup, stir) =>
    new Morphing(button, popup, stir, from === 'top' ? 1 : -1)

/** What the light of a press does to the words it falls on: how much brighter, and the white bloom round them (px, alpha). */
const LIT = { lift: 0.55, bloom: 7, alpha: 0.65 }

class Morphing implements Motion {
  readonly name = 'morph'
  /** (It lands slowing down, and the button stays still.) */
  readonly quiet = true
  readonly #button: HTMLElement
  readonly #popup: HTMLElement
  readonly #stir: () => void
  readonly #way: 1 | -1
  readonly #morph = new Morph()
  readonly #light = new PopupLight({ hold: 0.5, stack: 3.5 })
  #height: number
  #taken = false
  #landed = false
  #open = false
  #tempo: GlassTempo = 'default'
  /** Where the content lies in the popup. */
  #list: Box | null = null
  #frame: (Bridge & { canvas: Box }) | null = null

  constructor(button: HTMLElement, popup: HTMLElement, stir: () => void, way: 1 | -1) {
    this.#button = button
    this.#popup = popup
    this.#stir = stir
    this.#way = way
    this.#height = button.offsetHeight
    popup.addEventListener('pointerdown', this.#choose)
  }

  start(open: boolean): void {
    this.#open = open
    this.#landed = false
    this.#list = layContent(this.#popup)
    if (!open) return
    this.#taken = this.#morph.at > 0
    delete this.#button.dataset['glassReturning']
  }

  step(dt: number, open: boolean, tempo: GlassTempo): boolean {
    const moving = this.#morph.step(dt, open, tempo)
    const lit = this.#light.step(dt, open, this.#morph.at)
    this.#landed = !open && !moving
    this.#tempo = tempo
    return moving || (open && lit)
  }

  jump(open: boolean): void {
    this.#open = open
    this.#morph.jump(open)
    if (!this.#landed) this.#light.out()
  }

  lay(button: Seen, popup: Seen, drawn: boolean): void {
    const [from, to] = [boxOf(button), boxOf(popup)]
    const body = bodyOf(button)
    this.#height = button.look.height * button.swell
    if (!this.#taken) {
      this.#taken = true
      this.#light.take(button.look.pose?.glow, body.cx, body.cy, this.#height, from.width / from.height)
    }
    const { at } = this.#morph
    const shape = this.#morph.shape(body, from, to, popup.look.radius, this.#way)
    const { surface, card, out } = shape
    const light = this.#light.seen(surface, at, this.#height, this.#open ? undefined : body)
    this.#frame = {
      button,
      undo: body.undo,
      shape: { body: shape.body, list: surface, soft: 0.05, neck: 0, fade: [0, 0.5], card, out },
      at,
      end: popup.look.card,
      height: this.#height,
      parted: card === 1,
      light,
      pressed: false,
      faded: card,
      canvas: roomed(popupCanvas(button, popup), this.#way * MORPH.drop.by),
    }
    this.#button.toggleAttribute('data-glass-covered', drawn)
    castShadow(this.#popup, to, surface, out)
    this.#carry(shape, to, light, button.look.dpr)
  }

  /** (The popup's canvas draws it, from the first frame it has.) */
  button(own: Seen, _: Cursor, drawn: boolean): Part | null {
    return drawn ? null : own
  }

  popup(own: Seen, cursor: Cursor): Part {
    if (this.#frame === null) return this.popupAtRest(own, cursor)
    const { canvas, parted } = this.#frame
    return parted ? alone(own, canvas, this.#frame, cursor) : melted(own, canvas, this.#frame, cursor)
  }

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
    if (!this.#landed) return
    this.#landed = false
    this.#comeBack()
  }

  destroy(): void {
    this.#popup.removeEventListener('pointerdown', this.#choose)
  }

  /** The surface is back in: what is left of a choice's light goes out on the button, and its label comes back (glass.css). */
  #comeBack(): void {
    const button = this.#button
    const { left } = this.#light
    if (left > 0) hostOn(button)?.light(left)
    this.#light.out()
    const back = (event: AnimationEvent): void => {
      if (event.target !== button || event.animationName !== 'glass-words-return') return
      button.removeEventListener('animationend', back)
      button.removeEventListener('animationcancel', back)
      delete button.dataset['glassReturning']
    }
    button.addEventListener('animationend', back)
    button.addEventListener('animationcancel', back)
    button.dataset['glassReturning'] = this.#tempo
  }

  /** The content rides the glass, comes into focus on it, and is lit where the light of the press reaches it. */
  #carry({ surface }: Morphed, popup: Box, light: Lit | null, dpr: number): void {
    const list = this.#list
    if (list === null) return
    const { content, calm } = this.#morph
    const soft = MORPH.content.blur * (1 - smooth(0, 1, calm))
    // (Hardly blurred, a clipped box has a line down its side in WebKit.)
    softContent(this.#popup, content, soft * dpr >= 2 ? soft : 0, litAt(light, surface.cx, surface.cy))
    if (content > 0) placeContent(this.#popup, popup, surface, ride(surface, popup, list))
  }

  /** A choice lights the surface where it is pressed. */
  readonly #choose = (event: PointerEvent): void => {
    if (this.#light.chosen(event)) this.#stir()
  }
}

/** The popup's canvas, with room for how far the surface is carried past its place. */
const roomed = (canvas: Box, by: number): Box => ({
  ...canvas,
  top: canvas.top - Math.max(by, 0),
  height: canvas.height + Math.abs(by),
})

function litAt(light: Lit | null, x: number, y: number): string {
  if (light === null) return ''
  const amount = light.amount * Math.exp(-(((x - light.x) ** 2 + (y - light.y) ** 2) / Math.max(light.r, 1) ** 2))
  if (amount < 0.02) return ''
  const bloom = (LIT.bloom * Math.min(amount, 1)).toFixed(1)
  const alpha = (LIT.alpha * Math.min(amount / 2, 1)).toFixed(3)
  return `brightness(${(1 + amount * LIT.lift).toFixed(3)}) drop-shadow(0 0 ${bloom}px rgb(255 255 255 / ${alpha}))`
}

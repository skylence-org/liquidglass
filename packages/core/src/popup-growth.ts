/*!
 * How a menu's glass and its button's are drawn as one, after glass-popup.tsx of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, 1517fee: measure, carry, and the two lenses of `opening: 'grow'`). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * A popup that grows out of its button, drawn. The button's glass and the popup's are two canvases, one under the button's
 * label and one in the top layer, and one shape (popup-grow.ts): while it moves, each draws the part of it on its own side
 * of the button's box, and once the label has gone the popup's draws it whole. Both are ordinary glass that this sits on
 * (guest.ts). It steps the springs at the start of a frame, on the loop all glass shares, measures both boxes once, writes
 * what follows the glass (the label, the content, the shadow: custom properties that glass.css reads) and asks both glasses
 * for that frame. At rest it asks for nothing.
 *
 * Shut, the popup stays displayed on a `display` transition far longer than any closing (glass.css), which is finished
 * the moment the glass is back in its button.
 */

import { loopOf, type FrameLoop } from './frames.ts'
import { hostOn, seat, type Seen } from './guest.ts'
import { carry, layContent, putDown } from './popup-carry.ts'
import { MENU, Grow, smooth } from './popup-grow.ts'
import { bodyOf, boxOf, buttonPart, popupPart, restPart, type Frame } from './popup-parts.ts'
import type { GlassTempo } from './tempo.ts'

/** How long a picture may take to come before the popup is shown as it is, in seconds. */
const PATIENCE = 0.4

const isDrawn = (element: HTMLElement): boolean => element.dataset['glassTier'] === 'webgl2'

export class Growth {
  readonly #button: HTMLElement
  readonly #popup: HTMLElement
  readonly #tempo: () => GlassTempo
  readonly #loop: FrameLoop
  readonly #grow = new Grow()
  #open = false
  #moving = false
  /** Seconds the popup's glass has kept this waiting for its first picture. */
  #waited = 0
  /** The height the glass is shaded for: the button's, for as long as the popup is out. */
  #height = 0
  #frame: Frame | null = null
  /** The glass has come back into the button by itself, and greets it once it is let go. */
  #landed = false
  readonly #marks: (() => void)[] = []

  /** `button`: the element whose glass the popup grows out of. Both have glass already. */
  constructor(button: HTMLElement, popup: HTMLElement, win: Window, tempo: () => GlassTempo) {
    this.#button = button
    this.#popup = popup
    this.#tempo = tempo
    this.#loop = loopOf(win)
    popup.dataset['glassGrows'] = ''
    // (Glass drawn from the page's own content must not show this one in itself.)
    for (const element of [button, popup]) {
      if (Object.hasOwn(element.dataset, 'glassSkip')) continue
      element.dataset['glassSkip'] = ''
      this.#marks.push(() => {
        delete element.dataset['glassSkip']
      })
    }
    const doc = popup.ownerDocument
    const hidden = (): void => {
      if (doc.visibilityState === 'hidden' && this.#moving) this.#end()
    }
    doc.addEventListener('visibilitychange', hidden)
    this.#marks.push(() => {
      doc.removeEventListener('visibilitychange', hidden)
    })
    seat(button, (own) => {
      if (this.#frame === null) return this.#open ? null : own
      return buttonPart(own, this.#frame, this.#loop.cursor, this.#drawn)
    })
    seat(popup, (own) => {
      if (this.#frame !== null) return popupPart(own, this.#frame, this.#loop.cursor)
      return this.#open ? restPart(own, this.#height, this.#loop.cursor) : null
    })
  }

  /** Opens, from wherever it is; `atOnce` with no motion. */
  open(atOnce: boolean): void {
    this.#go(true, atOnce)
  }

  /** Goes back into the button, from wherever it is; `atOnce` with no motion. */
  close(atOnce: boolean): void {
    this.#go(false, atOnce)
  }

  /** The popup has gone, or is taken down: its button is as it was. */
  destroy(): void {
    this.#stop()
    seat(this.#button, null)
    seat(this.#popup, null)
    for (const unmark of this.#marks) unmark()
    delete this.#popup.dataset['glassGrows']
    if (this.#landed) hostOn(this.#button)?.nod()
  }

  #go(open: boolean, atOnce: boolean): void {
    this.#open = open
    this.#landed = false
    if (this.#height === 0) this.#height = this.#button.offsetHeight
    if (atOnce || this.#loop.still) {
      this.#end()
      return
    }
    this.#moving = true
    this.#waited = 0
    layContent(this.#popup)
    this.#popup.dataset['glassGrowing'] = ''
    this.#loop.follow(this.#step)
  }

  /** Where it is going, with no more motion. */
  #end(): void {
    this.#grow.jump(this.#open)
    this.#stop()
    if (this.#open) this.#button.dataset['glassCovered'] = ''
    // (Shut, the popup leaves now.)
    else for (const animation of this.#popup.getAnimations()) animation.finish()
    for (const element of [this.#button, this.#popup]) hostOn(element)?.wake()
  }

  /** No more frames, and nothing left of what they wrote. */
  #stop(): void {
    this.#moving = false
    this.#frame = null
    this.#loop.unfollow(this.#step)
    delete this.#popup.dataset['glassGrowing']
    putDown(this.#button, this.#popup)
    this.#quiet()
  }

  /** What was written on the two is no change of their look. */
  #quiet(): void {
    hostOn(this.#button)?.quiet()
    hostOn(this.#popup)?.quiet()
  }

  get #drawn(): boolean {
    return isDrawn(this.#popup)
  }

  /** A frame. True asks for the next one. */
  readonly #step = (dt: number): boolean => {
    const button = hostOn(this.#button)?.ahead(dt)
    const popup = hostOn(this.#popup)?.ahead(dt)
    // One of the two is drawn no more (its context went, the page asks for plain surfaces), or has left the page.
    const gone = !isDrawn(this.#button) || !button || !popup
    const drawn = this.#drawn
    if (!gone && !drawn) this.#waited += dt
    if (gone || this.#waited > PATIENCE || (!this.#open && popup.look.width === 0) || this.#loop.still) {
      this.#end()
      return false
    }
    // (Its first frame finds a glass that has not drawn yet, and draws it.)
    const waits = !drawn && this.#open && this.#waited > dt
    const moving = waits || this.#grow.step(dt, this.#open, this.#tempo())
    if (!moving) {
      this.#landed = !this.#open
      this.#end()
      return false
    }
    this.#frame = this.#measure(button, popup)
    carry(this.#button, this.#popup, this.#frame, this.#grow.content)
    this.#quiet()
    for (const element of [this.#button, this.#popup]) hostOn(element)?.wake()
    return true
  }

  #measure(button: Seen, popup: Seen): Frame {
    const body = bodyOf(button)
    this.#height = button.look.height * button.swell
    const { at } = this.#grow
    const box = boxOf(popup)
    const card = smooth(0, MENU.frost, at)
    return {
      button,
      body,
      popup: box,
      shape: this.#grow.shape(body, box, popup.look.radius),
      at,
      card,
      end: popup.look.card,
      height: this.#height,
      whole: this.#drawn && card === 1 && at >= MENU.label.until,
    }
  }
}

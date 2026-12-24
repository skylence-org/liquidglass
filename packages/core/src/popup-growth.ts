/*!
 * How a popup's glass and its button's are drawn as one, after glass-popup.tsx of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, 1517fee). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * A popup that comes out of its button, drawn. The button's glass and the popup's are two canvases, one under the button's
 * label and one in the top layer, and one shape: while it moves, each draws its part of it. Both are ordinary glass that
 * this sits on (guest.ts). It steps the motion (popup-motion.ts) at the start of a frame, on the loop all glass shares,
 * measures both boxes once, has the motion write what follows the glass (the label, the content, the shadow: custom
 * properties that glass.css reads) and asks both glasses for that frame. At rest it asks for nothing.
 *
 * Shut, the popup stays displayed for as long as it moves (`data-glass-growing`, glass.css), and says when the glass is
 * back in its button.
 */

import { loopOf, type FrameLoop } from './frames.ts'
import { hostOn, seat } from './guest.ts'
import type { Motion, Opening } from './popup-motion.ts'
import type { GlassTempo } from './tempo.ts'

/** How long a picture may take to come before the popup is shown as it is, in seconds. */
const PATIENCE = 0.4

const isDrawn = (element: HTMLElement): boolean => element.dataset['glassTier'] === 'webgl2'

export class Growth {
  readonly #button: HTMLElement
  readonly #popup: HTMLElement
  readonly #motion: Motion
  readonly #tempo: () => GlassTempo
  readonly #loop: FrameLoop
  #open = false
  #moving = false
  /** A frame of the motion has been laid out: the two glasses draw that. */
  #laid = false
  /** Seconds the popup's glass has kept this waiting for its first picture. */
  #waited = 0
  /** The glass has come back into the button by itself, and greets it once it is let go. */
  #landed = false
  /** Told when the glass is back in the button and the popup has gone. */
  #shut: (() => void) | null = null
  readonly #marks: (() => void)[] = []

  /** `button`: the element whose glass the popup comes out of. Both have glass already. */
  constructor(button: HTMLElement, popup: HTMLElement, win: Window, opening: Opening, tempo: () => GlassTempo) {
    this.#button = button
    this.#popup = popup
    const motion = opening(button, popup, () => {
      // (What is in it stays where it is until the frame has laid it out: hidden before that, it would miss the click of this press.)
      if (this.#open && !this.#moving && !this.#loop.still) this.#follow()
    })
    this.#motion = motion
    this.#tempo = tempo
    this.#loop = loopOf(win)
    popup.dataset['glassGrows'] = motion.name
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
    const { cursor } = this.#loop
    seat(button, (own) => {
      if (this.#laid) return motion.button(own, cursor, this.#drawn)
      return this.#open ? motion.buttonAtRest(own, cursor) : own
    })
    seat(popup, (own) => {
      if (this.#laid) return motion.popup(own, cursor)
      return this.#open ? motion.popupAtRest(own, cursor) : null
    })
  }

  /** Opens, from wherever it is; `atOnce` with no motion. */
  open(atOnce: boolean): void {
    this.#shut = null
    this.#go(true, atOnce)
  }

  /** Goes back into the button, from wherever it is; `atOnce` with no motion. `shut` hears that it is there, unless it opens again before. */
  close(atOnce: boolean, shut: () => void): void {
    this.#shut = shut
    this.#go(false, atOnce)
  }

  /** The popup has gone, or is taken down: its button is as it was. */
  destroy(): void {
    this.#stop(false)
    this.#motion.destroy?.()
    seat(this.#button, null)
    seat(this.#popup, null)
    for (const unmark of this.#marks) unmark()
    delete this.#popup.dataset['glassGrows']
    if (this.#landed && this.#motion.quiet !== true) hostOn(this.#button)?.nod()
  }

  #go(open: boolean, atOnce: boolean): void {
    this.#open = open
    this.#landed = false
    if (atOnce || this.#loop.still) {
      this.#end()
      return
    }
    // (Opened by no press, it is lit as by one: turned round on its way back it is not.)
    if (open && !this.#moving) hostOn(this.#button)?.light()
    this.#motion.start(open)
    this.#popup.dataset['glassGrowing'] = this.#motion.name
    this.#follow()
  }

  #follow(): void {
    this.#moving = true
    this.#waited = 0
    this.#loop.follow(this.#step)
  }

  /** Where it is going, with no more motion. */
  #end(): void {
    this.#motion.jump(this.#open)
    this.#stop(this.#open)
    // (Shut, the popup leaves now, wherever a transition of its own keeps it.)
    if (!this.#open) for (const animation of this.#popup.getAnimations()) animation.finish()
    this.#wake()
    // (Not within the frame: what hears it takes both glasses down.)
    if (this.#shut !== null) queueMicrotask(this.#shut)
    this.#shut = null
  }

  /** No more frames, and nothing left of what they wrote. */
  #stop(open: boolean): void {
    this.#moving = false
    this.#laid = false
    this.#loop.unfollow(this.#step)
    delete this.#popup.dataset['glassGrowing']
    this.#motion.end(open)
    this.#quiet()
  }

  /** What was written on the two is no change of their look. */
  #quiet(): void {
    for (const element of [this.#button, this.#popup]) hostOn(element)?.quiet()
  }

  #wake(): void {
    for (const element of [this.#button, this.#popup]) hostOn(element)?.wake()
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
    const moving = waits || this.#motion.step(dt, this.#open, this.#tempo())
    if (!moving) {
      this.#landed = !this.#open
      this.#end()
      return false
    }
    if (!Object.hasOwn(this.#popup.dataset, 'glassGrowing')) this.#popup.dataset['glassGrowing'] = this.#motion.name
    this.#motion.lay(button, popup, drawn)
    this.#laid = true
    this.#quiet()
    this.#wake()
    return true
  }
}

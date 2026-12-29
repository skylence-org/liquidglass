/*!
 * The look of Liquid Glass UI's popup family (github.com/bilalgursen/liquid-glass, ce60ac1: glass-popup.tsx and the
 * components on it), on native elements where theirs is on the UI SDK's. MIT License, Copyright (c) 2026 Bilal Abdullah
 * Gürşen; full notice in glass-shader.ts.
 */

/**
 * What a popover, a menu and a select list share: a top-layer element (`popover="manual"`) that lies against the
 * control that opened it (position.ts), made of the card glass with the pane's values (dialog-look.ts: every surface
 * that opens over the page has them), answers Escape and a press outside through the overlay (overlay.ts), and draws no
 * glass when it is shut. Over arbitrary page content the glass cannot picture, it stays the CSS material (css tier,
 * svg tier in Chromium); with a `backdrop` it draws on the webgl2 tier, as the dialog does.
 *
 * Their popup and its control are one body of glass. A menu's is here too, where its button's glass is drawn: it grows
 * out of it (popup-growth.ts). The others swell out of the control on a neck that thins and snaps; ours open and close with
 * a CSS spring out of the control (glass.css), as a menu does where no glass is drawn.
 */

import { type GlassOptics } from './card.ts'
import { focused, hearPresses, pressedKey } from './focus.ts'
import { holdStill } from './interaction.ts'
import { createOverlay, type Dismissal, type Overlay, type OverlayReason } from './overlay.ts'
import { popupGlass, type PopupGlass } from './popup-glass.ts'
import type { Opening } from './popup-motion.ts'
import { follow, restBox, type Follow, type PlaceOptions } from './position.ts'
import type { GlassTempo } from './tempo.ts'
import type { GlassTier } from './tier.ts'
import type { BackdropSource } from './webgl.ts'

/** The glass of a popup, as the dialog's: what you can tune, and the picture of the page behind it. */
export type PopupGlassOptions = {
  /** The glass's tint (0 to 1, default 0.6: white on a light page, black on a dark one). */
  tint?: number
  /** The glass's frost in CSS px, like `blur()` (default 10.25). */
  blur?: number
  /** Fine-tuning of the glass, over the popup's own (dialog-look.ts). */
  optics?: GlassOptics
  /**
   * The picture of the page behind the popup, or a selector for the part of the page it shows (see createGlass): with one,
   * it draws on the webgl2 tier. A menu without one takes the picture its button's glass is drawn from.
   */
  backdrop?: BackdropSource | string
  /** Redraw the backdrop on every frame, for a canvas that changes. */
  live?: boolean
  /** The highest tier to use. */
  tier?: GlassTier
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings). Default: the page's tempo (`setGlassTempo`). */
  tempo?: GlassTempo
}

export type PopupOptions = PlaceOptions &
  PopupGlassOptions & {
    /** The element the popup lies against (its anchor). */
    trigger: HTMLElement
    /** The popup is at least as wide as its trigger (a select's list). */
    matchWidth?: boolean
    /** Escape and Command-Period ask to close (default true). */
    closeOnEscape?: boolean
    /** A press outside asks to close (default true). */
    closeOnOutsidePress?: boolean
    /** The trigger goes while the popup is open, as the popup grows out of it (default: when it lies `over` it). */
    cover?: boolean
    /**
     * Where the trigger's glass is drawn (the webgl2 tier) that glass is the popup's: how it becomes it, and goes back
     * (popup-growth.ts). Elsewhere, and by default, the popup opens with the spring in glass.css.
     */
    opening?: Opening
    /** Elements a press on does not count as outside, besides the trigger (a submenu's parent). */
    ignore?: () => readonly Element[]
    /** Where focus goes on the way in, after the popup has opened: null or undefined leaves it on the popup. */
    initialFocus?: () => HTMLElement | null | undefined
    /** The visitor asked to close it: return `false` to keep it open. */
    onDismiss?: (dismissal: Dismissal) => boolean | void
    /** It has closed, by whatever means. */
    onHidden?: () => void
  }

/** The glass options that were given (a popup that looks as another does, as a submenu does, passes these on). */
export function glassOptionsOf(options: PopupGlassOptions): PopupGlassOptions {
  const { tint, blur, optics, backdrop, live, tier, tempo } = options
  return {
    ...(tint === undefined ? {} : { tint }),
    ...(blur === undefined ? {} : { blur }),
    ...(optics === undefined ? {} : { optics }),
    ...(backdrop === undefined ? {} : { backdrop }),
    ...(live === undefined ? {} : { live }),
    ...(tier === undefined ? {} : { tier }),
    ...(tempo === undefined ? {} : { tempo }),
  }
}

/** Sets an attribute and returns what puts it back as it was. */
export function setAttribute(element: HTMLElement, name: string, value: string): () => void {
  const before = element.getAttribute(name)
  element.setAttribute(name, value)
  return () => {
    if (before === null) element.removeAttribute(name)
    else element.setAttribute(name, before)
  }
}

let counter = 0

/** A fresh id for a part that needs one (to be named, described or controlled by another). */
export function freshId(kind: string): string {
  counter += 1
  return `glass-${kind}-${counter}`
}

/** An id on `element`, kept if it has one, and what takes a given one off. */
export function ensureId(element: HTMLElement, kind: string, restore: (() => void)[]): string {
  if (element.id === '') {
    element.id = freshId(kind)
    restore.push(() => {
      element.removeAttribute('id')
    })
  }
  return element.id
}

/** The inline properties the popup writes while it is open: its placement (position.ts), and with `matchWidth` its width. */
const PLACED = ['position', 'inset', 'margin', 'left', 'top', 'right', 'bottom'] as const
const MATCHED = 'min-width'
const VARIABLES = [
  '--glass-anchor-width',
  '--glass-anchor-height',
  '--glass-available-height',
  '--glass-origin',
] as const

export class Popup {
  readonly #element: HTMLElement
  readonly #options: PopupOptions
  readonly #overlay: Overlay
  readonly #restore: (() => void)[] = []
  #glass: PopupGlass | null = null
  #follow: Follow | null = null
  #destroyed = false
  /** What the page had set of what the popup writes (name, value, priority), from its opening until it has gone. */
  #placed: [string, string, string][] | null = null
  /** Whether the element had a `style` attribute of its own. */
  readonly #styled: boolean
  /** Why it was last asked to close, until it has closed. */
  #reason: OverlayReason | null = null
  /** What it grows out of while it is open: the trigger, or the button group it is an item of. Its glass is held still. */
  #source: HTMLElement | null = null

  constructor(element: HTMLElement, kind: string, options: PopupOptions) {
    this.#element = element
    this.#options = options
    this.#styled = element.hasAttribute('style')
    this.#overlay = createOverlay(element, {
      modal: false,
      ...(options.closeOnEscape === undefined ? {} : { closeOnEscape: options.closeOnEscape }),
      ...(options.closeOnOutsidePress === undefined ? {} : { closeOnOutsidePress: options.closeOnOutsidePress }),
      opener: options.trigger,
      ignore: () => [options.trigger, ...(options.ignore?.() ?? [])],
      ...(options.initialFocus === undefined ? {} : { initialFocus: options.initialFocus }),
      onDismiss: (dismissal) => {
        this.#reason = dismissal.reason
        return options.onDismiss?.(dismissal)
      },
      onHidden: this.#hidden,
    })
    // A press or focus in it: the visitor has gone on, and a dismissal that was refused is no longer why it closes.
    element.addEventListener('pointerdown', this.#forget)
    element.addEventListener('focusin', this.#forget)
    this.#mark(kind)
    this.#restore.push(hearPresses(element.ownerDocument.defaultView))
  }

  get open(): boolean {
    return this.#overlay.open
  }

  /** The tier drawing the popup's glass right now: `webgl2` once it has drawn, else the tier below. */
  get tier(): GlassTier {
    return this.#glass?.glass.tier ?? 'css'
  }

  /** The glass it has, for a popup that looks as this one does. */
  get look(): PopupGlassOptions {
    return this.#glass?.look ?? glassOptionsOf(this.#options)
  }

  show(): void {
    if (this.#destroyed || this.#overlay.open) return
    const element = this.#element
    const { trigger, matchWidth } = this.#options
    this.#placed ??= [...PLACED, ...(matchWidth === true ? [MATCHED] : [])].map((name) => [
      name,
      element.style.getPropertyValue(name),
      element.style.getPropertyPriority(name),
    ])
    this.#pace()
    this.#overlay.show()
    element.dataset['state'] = 'open'
    if (matchWidth === true) element.style.minWidth = `${restBox(trigger).width}px`
    this.#stop()
    this.#grow(true)
    this.#follow = follow(trigger, element, this.#options)
    // The glass is made once the popup is laid out, and taken off when it has gone: a shut popup costs nothing.
    this.#glass ??= this.#make()
    this.#glass.growth?.open(Object.hasOwn(element.dataset, 'glassAtOnce'))
  }

  #make(): PopupGlass {
    const { opening } = this.#options
    const source = this.#source
    const out = opening === undefined || source === null ? null : { button: source, opening }
    const made = popupGlass(this.#element, glassOptionsOf(this.#options), out)
    // (The trigger's label goes with the glass, not at once.)
    if (made.growth !== null) delete source?.dataset['glassCovered']
    return made
  }

  /** Closes it, calling nothing. */
  hide(): void {
    this.#overlay.hide()
  }

  /** Its own tempo, over the page's (glass.css times its opening by it), or none: the page's. It may change while open. */
  setTempo(tempo: GlassTempo | undefined): void {
    if (tempo === undefined) delete this.#element.dataset['glassTempo']
    else this.#element.dataset['glassTempo'] = tempo
  }

  /** Asks to close it as a visitor would: `onDismiss` runs, and it closes unless that returns `false`. */
  dismiss(reason: OverlayReason): void {
    this.#overlay.dismiss(reason)
  }

  /** Places it again, as its content has changed size. */
  update(): void {
    this.#follow?.update()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    this.#overlay.destroy()
    this.#element.removeEventListener('pointerdown', this.#forget)
    this.#element.removeEventListener('focusin', this.#forget)
    this.#gone()
    for (const restore of this.#restore.toReversed()) restore()
    delete this.#element.dataset['state']
    delete this.#element.dataset['side']
    delete this.#element.dataset['align']
    delete this.#element.dataset['glassAtOnce']
    if (!this.#styled && this.#element.getAttribute('style') === '') this.#element.removeAttribute('style')
  }

  readonly #forget = (): void => {
    this.#reason = null
  }

  /** It has closed, whoever closed it. */
  readonly #hidden = (): void => {
    if (this.#destroyed) return
    this.#pace()
    this.#element.dataset['state'] = 'closed'
    // Safari on macOS gives a pressed button no focus, so the overlay had no opener to give it back to: the trigger is
    // where it goes (but not on a Tab out, which goes on from where it is).
    // (Nor when its element has left the page: focus stays where it is.)
    const active = focused(this.#element.ownerDocument)
    if (this.#element.isConnected && this.#reason !== 'outside' && (active === null || this.#element.contains(active)))
      this.#options.trigger.focus({ preventScroll: true })
    this.#reason = null
    const growth = this.#glass?.growth
    if (growth) growth.close(Object.hasOwn(this.#element.dataset, 'glassAtOnce'), this.#left)
    else this.#release()
    this.#options.onHidden?.()
  }

  /** What a key opens or shuts is there, or gone, at once (glass.css). */
  #pace(): void {
    this.#element.toggleAttribute('data-glass-at-once', pressedKey(this.#element.ownerDocument.defaultView))
  }

  #stop(): void {
    this.#follow?.destroy()
    this.#follow = null
  }

  /** It is out of view: nothing follows, the trigger is as it was, the glass is off, and so is all it wrote to be placed. */
  #gone(): void {
    this.#stop()
    this.#grow(false)
    this.#glass?.growth?.destroy()
    this.#glass?.glass.destroy()
    this.#glass = null
    if (this.#placed === null) return
    const { style } = this.#element
    for (const name of [...this.#placed.map(([placed]) => placed), ...VARIABLES]) style.removeProperty(name)
    for (const [name, value, priority] of this.#placed) if (value !== '') style.setProperty(name, value, priority)
    this.#placed = null
  }

  /**
   * The trigger's glass is held still while the popup is open: hovered, it would swell under a popup that lies against it.
   * A popup that grows out of its trigger takes the trigger away too (`data-glass-covered`, glass.css): one that lies
   * `over` it, and a menu, which the original grows out of its button. Else the trigger would stay in view under the
   * panel with its own glass beneath it. Of a trigger that is an item of a glass button group, both are the group's.
   */
  #grow(on: boolean): void {
    if (this.#source !== null) {
      holdStill(this.#source, false)
      delete this.#source.dataset['glassCovered']
      this.#source = null
    }
    if (!on) return
    const { trigger, cover, over } = this.#options
    const item = Object.hasOwn(trigger.dataset, 'glassItem')
    this.#source = (item ? trigger.closest<HTMLElement>('[data-glass][data-glass-button-group]') : null) ?? trigger
    holdStill(this.#source, true)
    if (cover ?? over !== undefined) this.#source.dataset['glassCovered'] = ''
  }

  /** The attributes the CSS and the browser's accessibility tree read. */
  #mark(kind: string): void {
    const element = this.#element
    const { tint, blur, tempo } = this.#options
    this.#restore.push(
      setAttribute(element, 'popover', 'manual'),
      setAttribute(element, 'data-glass-popup', kind),
      setAttribute(element, 'data-glass-card', ''),
      setAttribute(element, 'data-state', 'closed'),
    )
    if (!element.hasAttribute('tabindex')) this.#restore.push(setAttribute(element, 'tabindex', '-1'))
    if (tempo !== undefined) this.#restore.push(setAttribute(element, 'data-glass-tempo', tempo))
    // (The tint and frost of the css tier, until the glass draws.)
    const look: Record<string, string> = {}
    if (tint !== undefined) {
      look['--glass-card-tint'] = `${Math.min(1, Math.max(0, tint)) * 100}%`
      look['--glass-card-tint-dark'] = look['--glass-card-tint']
    }
    if (blur !== undefined) look['--glass-card-blur'] = `${Math.max(0, blur)}px`
    for (const [name, value] of Object.entries(look)) {
      const before = element.style.getPropertyValue(name)
      element.style.setProperty(name, value)
      this.#restore.push(() => {
        if (before === '') element.style.removeProperty(name)
        else element.style.setProperty(name, before)
      })
    }
  }

  /** Takes the glass off, and stops following, once the popup has finished going (its way out is a transition). */
  #release(): void {
    const running = this.#element.getAnimations?.() ?? []
    void Promise.allSettled(running.map((animation) => animation.finished)).then(this.#left)
  }

  readonly #left = (): void => {
    if (!this.#overlay.open && !this.#destroyed) this.#gone()
  }
}

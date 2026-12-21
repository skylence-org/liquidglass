/*!
 * The behaviour and look of Liquid Glass UI's GlassDialog (github.com/bilalgursen/liquid-glass, ce60ac1:
 * src/components/liquid-glass/glass-dialog.tsx), on native elements where theirs is on the UI SDK's.
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * A dialog made of glass: a pane of card glass frosted further (dialog-look.ts) that rises in the middle of the page
 * over a dim, laid out as the Alerts page of Apple's Human Interface Guidelines (glass.css). It is a real
 * `<dialog>`: the browser gives the top layer, the inert page and the focus trap, and the overlay (overlay.ts) adds the
 * held scroll, Escape and the press outside, and the way focus returns. The glass is the card's (the `card` kind of
 * createGlass), so it is drawn by the one renderer, from a `backdrop` the caller passes (webgl2 tier). Over arbitrary
 * page content, which the glass cannot picture, it stays the CSS material (css tier: tint, frost and saturation).
 *
 * The markup is yours: a `<dialog>` holding `data-glass-dialog-title`, `data-glass-dialog-description`, a
 * `data-glass-dialog-footer` of buttons and any `data-glass-dialog-close` that should close it (its `value` is what
 * `returnValue` reports). Title and description name and describe it for assistive technology. On the way in focus goes to
 * the `autofocus` element, else what Tab reaches first (a text field's text selected), else the dialog, as the original's
 * does; an alert's goes to its first close part. (React's `autoFocus` writes no attribute, so it counts only first in line.)
 */

import { type GlassOptics } from './card.ts'
import { DIM, PANE_BLUR, PANE_TINT, paneOptics } from './dialog-look.ts'
import { tabbables } from './focus.ts'
import { createGlass, type Glass } from './glass.ts'
import { createOverlay, type Dismissal, type Overlay } from './overlay.ts'
import type { GlassTier } from './tier.ts'
import type { BackdropSource } from './webgl.ts'

export type GlassDialogOptions = {
  /**
   * An alert dialog (`role="alertdialog"`), for a question that must be answered: always modal, a press outside does
   * not close it, and focus starts on its first close part, the least destructive answer.
   */
  alert?: boolean
  /** `true` (the default): over the page, in the top layer. `false`: beside it, nothing dimmed. `'trap-focus'`: the page stays live, Tab stays inside, the page is dimmed. */
  modal?: boolean | 'trap-focus'
  /** Keeps the dialog and its dim inside the positioned box around it (an app preview) instead of over the page. Not modal: `'trap-focus'` unless `modal: false`. */
  inline?: boolean
  /** How dark the page goes behind it, 0 to 1 (default 0.3). `0` leaves it as it is, and so does `modal: false`. */
  dim?: number
  /** The pane's tint (0 to 1, default 0.6: white on a light page, black on a dark one). */
  tint?: number
  /** The pane's frost in CSS px, like `blur()` (default 10.25). */
  blur?: number
  /** Fine-tuning of the pane's glass, over the dialog's own (dialog-look.ts). */
  optics?: GlassOptics
  /** The picture of the page behind the pane (see createGlass): with one, the pane draws on the webgl2 tier. */
  backdrop?: BackdropSource
  /** Redraw the backdrop on every frame, for a canvas that changes. */
  live?: boolean
  /** The highest tier to use. */
  tier?: GlassTier
  /** Escape and Command-Period ask to close (default true). */
  closeOnEscape?: boolean
  /** A press on the dim asks to close (default true; an alert never). */
  closeOnOutsidePress?: boolean
  /** Elements a press on does not count as outside (the trigger of a non-modal dialog). */
  ignore?: () => readonly Element[]
  /** Moves a dialog that is not in the top layer to this element while it is open (see overlay.ts). */
  portal?: Element
  /** The visitor asked to close it: return `false` to keep it open. */
  onDismiss?: (dismissal: Dismissal) => boolean | void
}

export type GlassDialog = {
  /** Whether the dialog is open. */
  readonly open: boolean
  /** The tier drawing the pane right now: `webgl2` once its glass has drawn, else `css`. */
  readonly tier: GlassTier
  /** Opens it. */
  show(): void
  /** Closes it; `returnValue` is what the dialog's own `returnValue` reports. */
  close(returnValue?: string): void
  /** Takes everything off: the glass, the listeners, and the attributes it set, and closes it. Safe to call twice. */
  destroy(): void
}

const dialogs = new WeakMap<HTMLDialogElement, GlassDialog>()
let counter = 0

/** Makes a glass dialog of `element`. One per element: calling it again returns the dialog the element has. */
export function createDialog(element: HTMLDialogElement, options: GlassDialogOptions = {}): GlassDialog {
  const existing = dialogs.get(element)
  if (existing !== undefined) return existing
  const view = new DialogView(element, options)
  dialogs.set(element, view)
  return view
}

/** Sets an attribute and returns what puts it back as it was. */
function setAttribute(element: HTMLElement, name: string, value: string): () => void {
  const before = element.getAttribute(name)
  element.setAttribute(name, value)
  return () => {
    if (before === null) element.removeAttribute(name)
    else element.setAttribute(name, before)
  }
}

/** What a dialog that is not an alert focuses on the way in: an `autofocus` element, else what Tab reaches first, else itself. A text field has its text selected. */
function fieldFocus(element: HTMLDialogElement): HTMLElement {
  const target = element.querySelector<HTMLElement>('[autofocus]') ?? tabbables(element).find((n) => n.tabIndex >= 0)
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    target.focus({ preventScroll: true })
    target.select()
  }
  return target ?? element
}

class DialogView implements GlassDialog {
  readonly #element: HTMLDialogElement
  readonly #options: GlassDialogOptions
  readonly #overlay: Overlay
  readonly #modal: boolean | 'trap-focus'
  readonly #dim: HTMLElement | null
  readonly #restore: (() => void)[] = []
  readonly #offs: (() => void)[] = []
  #glass: Glass | null = null
  #destroyed = false
  /** Whether the element had a `style` attribute of its own. */
  readonly #styled: boolean

  constructor(element: HTMLDialogElement, options: GlassDialogOptions) {
    this.#element = element
    this.#styled = element.hasAttribute('style')
    this.#options = options
    const alert = options.alert === true
    const inline = options.inline === true
    this.#modal = inline ? (options.modal === false ? false : 'trap-focus') : alert ? true : (options.modal ?? true)
    const dim = Math.min(1, Math.max(0, options.dim ?? DIM))
    this.#overlay = createOverlay(element, {
      modal: this.#modal,
      ...(options.closeOnEscape === undefined ? {} : { closeOnEscape: options.closeOnEscape }),
      ...(alert
        ? { closeOnOutsidePress: false }
        : options.closeOnOutsidePress === undefined
          ? {}
          : { closeOnOutsidePress: options.closeOnOutsidePress }),
      // An alert starts on its first answer (the least destructive); a dialog on what asks for focus, else on what Tab
      // reaches first (a field has its text selected), as the original's does, else itself.
      initialFocus: () =>
        alert ? element.querySelector<HTMLElement>('[data-glass-dialog-close]') : fieldFocus(element),
      ...(options.ignore === undefined ? {} : { ignore: options.ignore }),
      ...(options.portal === undefined ? {} : { portal: options.portal }),
      ...(options.onDismiss === undefined ? {} : { onDismiss: options.onDismiss }),
      onHidden: this.#hidden,
    })
    this.#mark(element, alert, inline, dim)
    this.#dim = this.#modal === 'trap-focus' && dim > 0 ? this.#dimmer(element) : null
    this.#listen(element)
  }

  get open(): boolean {
    return this.#overlay.open
  }

  get tier(): GlassTier {
    return this.#glass?.tier ?? 'css'
  }

  show(): void {
    if (this.#destroyed || this.#overlay.open) return
    this.#name()
    this.#overlay.show()
    this.#element.dataset['state'] = 'open'
    if (this.#dim !== null) this.#dim.dataset['state'] = 'open'
    // The glass is made once the dialog is laid out, and taken off when it has gone: a closed dialog costs nothing.
    this.#glass ??= createGlass(this.#element, {
      kind: 'card',
      tint: this.#options.tint ?? PANE_TINT,
      blur: this.#options.blur ?? PANE_BLUR,
      optics: paneOptics(this.#options.optics),
      ...(this.#options.backdrop === undefined ? {} : { backdrop: this.#options.backdrop }),
      ...(this.#options.live === undefined ? {} : { live: this.#options.live }),
      ...(this.#options.tier === undefined ? {} : { tier: this.#options.tier }),
    })
  }

  close(returnValue = ''): void {
    this.#overlay.hide(returnValue)
  }

  /** It has closed, whoever closed it. */
  readonly #hidden = (): void => {
    if (this.#destroyed) return
    this.#element.dataset['state'] = 'closed'
    if (this.#dim !== null) this.#dim.dataset['state'] = 'closed'
    this.#release()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    this.#overlay.destroy()
    this.#glass?.destroy()
    this.#glass = null
    for (const off of this.#offs) off()
    this.#dim?.remove()
    for (const restore of this.#restore.toReversed()) restore()
    delete this.#element.dataset['state']
    if (!this.#styled && this.#element.getAttribute('style') === '') this.#element.removeAttribute('style')
    dialogs.delete(this.#element)
  }

  /** The attributes the CSS and the browser's accessibility tree read. */
  #mark(element: HTMLDialogElement, alert: boolean, inline: boolean, dim: number): void {
    const { tint, blur } = this.#options
    this.#restore.push(setAttribute(element, 'data-glass-dialog', ''), setAttribute(element, 'data-glass-card', ''))
    if (!element.hasAttribute('tabindex')) this.#restore.push(setAttribute(element, 'tabindex', '-1'))
    if (alert)
      this.#restore.push(setAttribute(element, 'data-glass-alert', ''), setAttribute(element, 'role', 'alertdialog'))
    if (inline) this.#restore.push(setAttribute(element, 'data-glass-inline', ''))
    if (this.#modal === 'trap-focus') this.#restore.push(setAttribute(element, 'aria-modal', 'true'))
    // (The tint and frost of the css tier, until the glass draws.)
    const look: Record<string, string> = { '--glass-dialog-dim': `${dim * 100}%` }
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

  /** A dim of its own for a dialog that is not in the top layer (it has no backdrop). */
  #dimmer(element: HTMLDialogElement): HTMLElement {
    const dim = element.ownerDocument.createElement('div')
    dim.dataset['glassDialogDim'] = ''
    dim.dataset['state'] = 'closed'
    dim.setAttribute('aria-hidden', 'true')
    dim.style.setProperty('--glass-dialog-dim', element.style.getPropertyValue('--glass-dialog-dim'))
    if (Object.hasOwn(element.dataset, 'glassInline')) dim.dataset['glassInline'] = ''
    element.before(dim)
    return dim
  }

  #listen(element: HTMLDialogElement): void {
    const onClick = (event: MouseEvent): void => {
      const part =
        event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-glass-dialog-close]') : null
      // A close part marked `data-glass-dialog-hold` is closed by its owner (an action that is still running).
      if (part === null || !element.contains(part) || event.defaultPrevented || part.disabled) return
      if (Object.hasOwn(part.dataset, 'glassDialogHold')) return
      this.#overlay.dismiss('close', part.value)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      // Command-Period cancels, as it does an alert on Apple platforms: it is Escape.
      if (!event.metaKey || event.key !== '.') return
      event.preventDefault()
      if (this.#options.closeOnEscape !== false) this.#overlay.dismiss('escape')
    }
    element.addEventListener('click', onClick)
    element.addEventListener('keydown', onKeyDown)
    this.#offs.push(
      () => {
        element.removeEventListener('click', onClick)
      },
      () => {
        element.removeEventListener('keydown', onKeyDown)
      },
    )
  }

  /** Names and describes the dialog from its title and description, as they are now. */
  #name(): void {
    for (const [part, attribute] of [
      ['title', 'aria-labelledby'],
      ['description', 'aria-describedby'],
    ] as const) {
      const node = this.#element.querySelector<HTMLElement>(`[data-glass-dialog-${part}]`)
      if (node === null || this.#element.hasAttribute(attribute)) continue
      if (node.id === '') {
        node.id = `glass-dialog-${++counter}-${part}`
        this.#restore.push(() => {
          node.removeAttribute('id')
        })
      }
      this.#restore.push(setAttribute(this.#element, attribute, node.id))
    }
  }

  /** Takes the glass off once the dialog has finished going (its way out is a transition). */
  #release(): void {
    const element = this.#element
    const gone = (): void => {
      if (this.#overlay.open || this.#glass === null) return
      this.#glass.destroy()
      this.#glass = null
    }
    const running = element.getAnimations?.() ?? []
    void Promise.allSettled(running.map((animation) => animation.finished)).then(gone)
  }
}

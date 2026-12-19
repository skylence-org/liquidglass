/**
 * Overlay plumbing: what a dialog, and the popups after it, need of the page around them. A
 * `<dialog>` (or an element with the `popover` attribute) is shown and hidden through the browser's
 * own methods, which give the top layer and, for a modal dialog, the inert page and the way focus
 * returns. What the browser does not give is here: the page's scroll held still, Escape and a
 * press outside answered the same in every kind of overlay (only the topmost one answers), focus
 * held inside a dialog that leaves the page live (`modal: 'trap-focus'`), focus put where you
 * want it on the way in and sent back to where it was on the way out, and an optional portal
 * for what is not in the top layer (a non-modal dialog shown inside a transformed or clipped box).
 *
 * The overlay does not style anything and draws no glass (dialog.ts does). Closing it is a
 * request: `dismiss` and the visitor's own Escape or outside press call `onDismiss`, and the
 * overlay closes unless that returns `false`, which is how a controlled component keeps it open
 * until its owner says so. `show` and `hide` are yours and call nothing.
 */

import { focused, tabbables, wrapTab } from './focus.ts'
import { holdScroll, releaseScroll } from './scroll-lock.ts'

/** Why the visitor closed an overlay. `form`: the browser closed it (a `<form method="dialog">` submitted). */
export type OverlayReason = 'escape' | 'outside' | 'close' | 'form'

export type Dismissal = {
  reason: OverlayReason
  /** What a dialog reports as its `returnValue`: the value of the button that closed it, or ''. */
  returnValue: string
}

export type OverlayOptions = {
  /**
   * `true` (the default): a modal `<dialog>` (`showModal()`): the page is inert, its scroll is held and
   * focus stays in the dialog. `false`: beside the page (`show()`). `'trap-focus'`: beside the page
   * too, but Tab cannot leave. Only a dialog is modal: other elements are shown beside the page.
   */
  modal?: boolean | 'trap-focus'
  /** Escape asks to close (default true). When false, Escape is swallowed and closes nothing. */
  closeOnEscape?: boolean
  /** A press outside asks to close (default true); on a modal dialog, a press on the dim. */
  closeOnOutsidePress?: boolean
  /** Where focus goes on the way in, after the browser's own pick; null or undefined leaves it. */
  initialFocus?: () => HTMLElement | null | undefined
  /** Elements a press on does not count as outside, as the button that opened a non-modal overlay. */
  ignore?: () => readonly Element[]
  /** Moves the element here while it is open, and back where it was when it closes. */
  portal?: Element
  /** It has closed, by whatever means (`hide`, a dismissal, the browser closing a dialog): for what depends on it being open. */
  onHidden?: () => void
  /** The visitor asked to close it. Return `false` to keep it open. */
  onDismiss?: (dismissal: Dismissal) => boolean | void
}

export type Overlay = {
  /** Whether it is open. */
  readonly open: boolean
  /** Opens it. Nothing happens when it is open. */
  show(): void
  /** Closes it, reporting `returnValue` as a dialog's. Calls nothing. */
  hide(returnValue?: string): void
  /** Asks to close it as a visitor would: `onDismiss` runs, and it closes unless that returns `false`. */
  dismiss(reason: OverlayReason, returnValue?: string): void
  /** Closes it if it is open and takes every listener off. Safe to call twice. */
  destroy(): void
}

/** The open overlays, the last the topmost: only it answers Escape and a press outside. */
const stack: OverlayView[] = []

/** Makes an overlay of `element`: a `<dialog>`, or an element with `popover="manual"`. See the file's comment. */
export function createOverlay(element: HTMLElement, options: OverlayOptions = {}): Overlay {
  return new OverlayView(element, options)
}

class OverlayView implements Overlay {
  readonly #element: HTMLElement
  readonly #options: OverlayOptions
  readonly #doc: Document
  readonly #modal: boolean | 'trap-focus'
  #open = false
  #opener: HTMLElement | null = null
  #home: Comment | null = null
  #held = false
  #pressed = false
  #offs: (() => void)[] = []

  constructor(element: HTMLElement, options: OverlayOptions) {
    this.#element = element
    this.#options = options
    this.#doc = element.ownerDocument
    this.#modal =
      element instanceof HTMLDialogElement
        ? (options.modal ?? true)
        : options.modal === 'trap-focus'
          ? 'trap-focus'
          : false
  }

  get open(): boolean {
    return this.#open
  }

  show(): void {
    if (this.#open) return
    const element = this.#element
    this.#open = true
    this.#opener = focused(this.#doc)
    this.#moveIn()
    if (element instanceof HTMLDialogElement) {
      if (this.#modal === true) element.showModal()
      else element.show()
    } else if (element.hasAttribute('popover')) element.showPopover()
    else element.hidden = false
    if (this.#modal === true) {
      holdScroll(this.#doc)
      this.#held = true
    }
    stack.push(this)
    this.#offs = this.#listen()
    this.#options.initialFocus?.()?.focus()
  }

  hide(returnValue = ''): void {
    if (!this.#open) return
    const element = this.#element
    // (The browser's own `close` event is heard by nothing now: this is not a dismissal.)
    this.#leave()
    if (element instanceof HTMLDialogElement) {
      if (element.open) element.close(returnValue)
    } else if (element.hasAttribute('popover')) element.hidePopover()
    else element.hidden = true
    this.#moveOut()
    this.#options.onHidden?.()
  }

  dismiss(reason: OverlayReason, returnValue = ''): void {
    if (!this.#open) return
    if (this.#options.onDismiss?.({ reason, returnValue }) === false) return
    this.hide(returnValue)
  }

  destroy(): void {
    this.hide()
  }

  /** Everything that ends with being open: the listeners, the scroll, the stack and focus. */
  #leave(): void {
    this.#open = false
    for (const off of this.#offs) off()
    this.#offs = []
    if (this.#held) releaseScroll(this.#doc)
    this.#held = false
    const at = stack.indexOf(this)
    if (at >= 0) stack.splice(at, 1)
  }

  /** Back where it was in the page, and focus back where it was. */
  #moveOut(): void {
    if (this.#home !== null) {
      this.#home.replaceWith(this.#element)
      this.#home = null
    }
    const opener = this.#opener
    this.#opener = null
    if (opener?.isConnected === true) opener.focus({ preventScroll: true })
  }

  #moveIn(): void {
    const { portal } = this.#options
    if (portal === undefined || this.#element.parentNode === portal) return
    this.#home = this.#doc.createComment('overlay')
    this.#element.replaceWith(this.#home)
    portal.append(this.#element)
  }

  get #topmost(): boolean {
    return stack.at(-1) === this
  }

  #outside(target: EventTarget | null): boolean {
    if (!(target instanceof Node) || this.#element.contains(target)) return false
    return this.#options.ignore?.().every((node) => !node.contains(target)) ?? true
  }

  /** Hears the visitor; returns what stops listening. */
  #listen(): (() => void)[] {
    const element = this.#element
    const doc = this.#doc
    const offs: (() => void)[] = []
    const onDoc = <K extends keyof DocumentEventMap>(
      type: K,
      handler: (event: DocumentEventMap[K]) => void,
      capture = false,
    ): void => {
      doc.addEventListener(type, handler, capture)
      offs.push(() => {
        doc.removeEventListener(type, handler, capture)
      })
    }
    const onElement = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
    ): void => {
      element.addEventListener(type, handler)
      offs.push(() => {
        element.removeEventListener(type, handler)
      })
    }
    onDoc('keydown', this.#keydown)
    // A dialog the browser closes itself: Escape that the page did not answer, a form that submits.
    onElement('cancel', this.#cancel)
    onElement('close', this.#closed)
    if (this.#modal === true) {
      // The dim is the dialog's own backdrop: a press on it lands on the dialog, outside its box.
      onElement('pointerdown', this.#dimDown)
      onElement('click', this.#dimClick)
    } else onDoc('pointerdown', this.#pointerdown, true)
    if (this.#modal === 'trap-focus') onDoc('focusin', this.#focusin)
    return offs
  }

  readonly #keydown = (event: KeyboardEvent): void => {
    if (!this.#topmost || event.defaultPrevented || event.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      if (this.#options.closeOnEscape !== false) this.dismiss('escape')
    } else if (event.key === 'Tab' && this.#modal === 'trap-focus') wrapTab(this.#element, event)
  }

  readonly #focusin = (event: FocusEvent): void => {
    if (!this.#topmost || !this.#outside(event.target)) return
    const first = tabbables(this.#element)[0] ?? this.#element
    first.focus()
  }

  readonly #cancel = (event: Event): void => {
    // The browser's own close is never taken: the request goes through `dismiss`, as a press does.
    event.preventDefault()
    if (this.#topmost && this.#options.closeOnEscape !== false) this.dismiss('escape')
  }

  /** The browser closed the dialog by itself: a dismissal after the fact, undone if `onDismiss` refuses. */
  readonly #closed = (): void => {
    const element = this.#element
    if (!this.#open || !(element instanceof HTMLDialogElement) || element.open) return
    const returnValue = element.returnValue
    if (this.#options.onDismiss?.({ reason: 'form', returnValue }) === false) {
      if (this.#modal === true) element.showModal()
      else element.show()
      return
    }
    this.#leave()
    this.#moveOut()
    this.#options.onHidden?.()
  }

  readonly #pointerdown = (event: PointerEvent): void => {
    if (!this.#topmost || !this.#outside(event.target) || this.#options.closeOnOutsidePress === false) return
    this.dismiss('outside')
  }

  /** Whether a press lands on the dialog's backdrop: on the dialog, but not in its box. */
  #onDim(event: MouseEvent): boolean {
    if (event.target !== this.#element) return false
    const box = this.#element.getBoundingClientRect()
    return (
      event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
    )
  }

  /** A press that starts on the dim and ends on it is outside; one that started inside the dialog and was dragged out is not. */
  readonly #dimDown = (event: PointerEvent): void => {
    this.#pressed = this.#onDim(event)
  }

  readonly #dimClick = (event: MouseEvent): void => {
    const pressed = this.#pressed
    this.#pressed = false
    if (pressed && this.#onDim(event) && this.#topmost && this.#options.closeOnOutsidePress !== false)
      this.dismiss('outside')
  }
}

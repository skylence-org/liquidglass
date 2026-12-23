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
 * until its owner says so. `show` and `hide` are yours and call nothing. An overlay whose element leaves the page
 * while it is open (removed, or put away by a router that keeps its pages) closes and lets go of the page by itself.
 */

import { composing, focused, tabbables, wrapTab } from './focus.ts'
import { listenForDim } from './overlay-dim.ts'
import { holdScroll, releaseScroll } from './scroll-lock.ts'

/**
 * Why the visitor closed an overlay. `form`: a `<form method="dialog">` submitted. `browser`: the browser closed it
 * by itself in another way (the page called `close()` on a dialog, or light-dismissed a `popover="auto"`).
 * `hidden`: nobody closed it, the page it is on was put away and kept (Vue's `KeepAlive`, a router of Angular's that
 * keeps its pages). The bindings give that one, core never does.
 */
export type OverlayReason = 'escape' | 'outside' | 'close' | 'form' | 'browser' | 'hidden'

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
  /** Escape and Command-Period (Escape on Apple platforms) ask to close (default true). When false, both are swallowed. */
  closeOnEscape?: boolean
  /** A press outside asks to close (default true); on a modal dialog, a press on the dim. */
  closeOnOutsidePress?: boolean
  /** Where focus goes on the way in, after the browser's own pick; null or undefined leaves it. */
  initialFocus?: () => HTMLElement | null | undefined
  /** Where focus goes when it is destroyed while open and nothing had focus before it (Safari on macOS gives a pressed button none). */
  opener?: HTMLElement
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
  /**
   * Closes it if it is open and takes every listener off. Safe to call twice. Focus inside it goes back once the caller
   * is done, and not at all when another overlay has shown the element again by then: it stays on the control that has it.
   */
  destroy(): void
}

/** The open overlays, the last the topmost: only it answers Escape and a press outside. */
const stack: OverlayView[] = []

/** What had focus before an element whose overlay has just been destroyed while open: one made again over it in the same task (a new look) sends focus back there. */
const openers = new WeakMap<HTMLElement, HTMLElement>()

/** Hears an element leave the page. It watches only while an overlay is open. */
let watcher: MutationObserver | null = null

/** Watches the document `node` is in, and every shadow root on the way there (an observer does not see into them). */
function watchPage(node: Node): void {
  watcher ??= new MutationObserver(() => {
    for (const view of stack.toReversed()) view.leave()
  })
  let root = node.getRootNode()
  watcher.observe(root, { childList: true, subtree: true })
  while (root instanceof ShadowRoot) {
    root = root.host.getRootNode()
    watcher.observe(root, { childList: true, subtree: true })
  }
}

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
  #submitted = false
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
    const active = focused(this.#doc)
    // Focus is in it already, or nowhere (the way back from a portal takes it off): it was taken off while open and is made again.
    const within = active !== null && this.#element.contains(active)
    this.#opener = active === null || within ? (openers.get(this.#element) ?? null) : active
    this.#moveIn()
    try {
      this.#present()
    } catch (error) {
      // (A disconnected element cannot be shown: leave it as it was, not open and moved.)
      this.#moveOut()
      throw error
    }
    this.#open = true
    this.#submitted = false
    if (this.#modal === true) {
      holdScroll(this.#doc)
      this.#held = true
    }
    stack.push(this)
    watchPage(this.#element)
    if (this.#home !== null) watchPage(this.#home)
    this.#offs = this.#listen()
    if (!within) this.#options.initialFocus?.()?.focus()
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

  /** Closes it if its element has left the page, or from a portal the place it came from. Focus stays where it is. */
  leave(): void {
    const { isConnected: there } = this.#element
    if (!this.#open || (there && this.#home?.isConnected !== false)) return
    // (Taken off the page itself, it is not put back on it.)
    if (!there) {
      this.#home?.remove()
      this.#home = null
    }
    const opener = this.#opener
    this.#opener = null
    this.hide()
    // (For `destroy`: a framework may take the element off the page first, and the overlay down after.)
    this.#opener = opener
  }

  destroy(): void {
    const known = this.#opener
    this.#opener = null
    if (!this.#open) {
      this.#giveBack(known)
      return
    }
    const opener = known ?? this.#options.opener ?? null
    this.hide()
    if (opener !== null) openers.set(this.#element, opener)
    queueMicrotask(() => {
      openers.delete(this.#element)
      if (!stack.some((view) => view.#element === this.#element)) this.#giveBack(opener)
    })
  }

  /** The browser's own way of showing the element. It throws when the element cannot be shown (not connected). */
  #present(): void {
    const element = this.#element
    if (element instanceof HTMLDialogElement) {
      if (this.#modal === true) element.showModal()
      else element.show()
    } else if (element.hasAttribute('popover')) element.showPopover()
    else element.hidden = false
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
    if (stack.length === 0) watcher?.disconnect()
  }

  /** Back where it was in the page, and focus back where it was. */
  #moveOut(): void {
    if (this.#home !== null) {
      this.#home.replaceWith(this.#element)
      this.#home = null
    }
    const opener = this.#opener
    this.#opener = null
    this.#giveBack(opener)
  }

  /** Focus goes back to `opener`, unless the visitor took it on to the page (as the browser does). */
  #giveBack(opener: HTMLElement | null): void {
    if (opener?.isConnected === true && this.#element.contains(focused(this.#doc) ?? this.#element))
      opener.focus({ preventScroll: true })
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
    onElement('submit', this.#submit)
    // A popover the browser light-dismisses (`popover="auto"`).
    onElement('toggle', this.#toggled)
    if (this.#modal === true) {
      // The dim is the dialog's own backdrop: a press on it lands on the dialog, outside its box.
      offs.push(
        listenForDim(element, () => {
          if (this.#topmost && this.#options.closeOnOutsidePress !== false) this.dismiss('outside')
        }),
      )
    } else onDoc('pointerdown', this.#pointerdown, true)
    if (this.#modal === 'trap-focus') onDoc('focusin', this.#focusin)
    return offs
  }

  readonly #keydown = (event: KeyboardEvent): void => {
    if (!this.#topmost || event.defaultPrevented || composing(event)) return
    if (event.key === 'Escape' || (event.metaKey && event.key === '.')) {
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

  /** A `method="dialog"` form inside it submits (that closes the dialog): the close that follows is its. */
  readonly #submit = (event: SubmitEvent): void => {
    const { target, submitter } = event
    const method = submitter?.getAttribute('formmethod') ?? (target instanceof HTMLFormElement ? target.method : '')
    this.#submitted = method.toLowerCase() === 'dialog'
  }

  /** The browser closed the dialog by itself: a dismissal after the fact, undone if `onDismiss` refuses. */
  readonly #closed = (): void => {
    const element = this.#element
    if (!this.#open || !(element instanceof HTMLDialogElement) || element.open) return
    this.#browserClosed(this.#submitted ? 'form' : 'browser', element.returnValue)
    this.#submitted = false
  }

  /** The browser took a popover out of the top layer (light dismiss, or a `hidePopover()` of the page's). */
  readonly #toggled = (event: Event): void => {
    const element = this.#element
    if (!this.#open || !element.hasAttribute('popover') || !('newState' in event) || event.newState !== 'closed') return
    if (element.matches(':popover-open')) return
    this.#browserClosed('browser', '')
  }

  /** It is already closed: report it, and open it again if `onDismiss` refuses; else let go of everything. */
  #browserClosed(reason: OverlayReason, returnValue: string): void {
    if (this.#options.onDismiss?.({ reason, returnValue }) === false) {
      this.#present()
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
}

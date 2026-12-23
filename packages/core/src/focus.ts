/**
 * What an overlay needs to know about focus and the keys: what can take focus, what has it, keeping Tab inside an element,
 * and whether a key was what was last pressed.
 */

/** (An element with a negative `tabindex` takes focus from a script or a press, and Tab passes it by.) */
const TABBABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
  '[contenteditable]:not([contenteditable="false"])',
]
  .map((selector) => `${selector}:not([tabindex^="-"])`)
  .join(',')

/** The elements Tab reaches inside `element` that are drawn, in tab order. */
export function tabbables(element: HTMLElement): HTMLElement[] {
  return [...element.querySelectorAll<HTMLElement>(TABBABLE)].filter((node) => node.getClientRects().length > 0)
}

/** The element that has focus, if it is not the page itself. */
export function focused(doc: Document): HTMLElement | null {
  const active = doc.activeElement
  const view = doc.defaultView?.HTMLElement
  return view !== undefined && active instanceof view && active !== doc.body && active !== doc.documentElement
    ? active
    : null
}

/** Tab (or Shift+Tab) at the end of `element` goes round to its other end, and from outside it comes in. */
export function wrapTab(element: HTMLElement, event: KeyboardEvent): void {
  const nodes = tabbables(element)
  const first = nodes[0]
  const last = nodes.at(-1)
  const active = element.ownerDocument.activeElement
  if (first === undefined || last === undefined) {
    event.preventDefault()
    element.focus()
  } else if (event.shiftKey && (active === first || !element.contains(active))) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || !element.contains(active))) {
    event.preventDefault()
    first.focus()
  }
}

/**
 * Whether a key press belongs to an input method: it takes a word of Japanese or Chinese, say, and means nothing to the
 * page. Safari sends the Enter that ends a composition after `compositionend`, with `isComposing` false: its key code, 229,
 * is what still tells.
 */
// oxlint-disable-next-line typescript/no-deprecated -- nothing else says so
export const composing = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229

type Heard = { key: boolean; users: number; stop: () => void }

const pages = new WeakMap<Window, Heard>()

/**
 * Whether the last press anywhere on the page was a key, for as long as someone hears the presses (`hearPresses`). What a
 * key opens or shuts is there, or gone, at once, as in Liquid Glass UI (glass-popup.tsx, `byKey`): a key is pressed many
 * times a day, and motion would only make it feel slow. (A framework may open a popup after the event is over, so the event
 * itself is no help.)
 */
export const pressedKey = (win: Window | null): boolean => win !== null && pages.get(win)?.key === true

/** Hears the presses on the page, once for all who ask. Returns what ends it. */
export function hearPresses(win: Window | null): () => void {
  if (win === null) return () => {}
  const page = pages.get(win) ?? listen(win)
  page.users++
  return () => {
    page.users--
    if (page.users > 0) return
    page.stop()
    pages.delete(win)
  }
}

function listen(win: Window): Heard {
  const key = (): void => {
    page.key = true
  }
  const pointer = (): void => {
    page.key = false
  }
  const options = { capture: true, passive: true }
  win.addEventListener('keydown', key, options)
  win.addEventListener('pointerdown', pointer, options)
  const page: Heard = {
    key: false,
    users: 0,
    stop: () => {
      win.removeEventListener('keydown', key, options)
      win.removeEventListener('pointerdown', pointer, options)
    },
  }
  pages.set(win, page)
  return page
}

/** What an overlay needs to know about focus: what can take it, what has it, and keeping Tab inside an element. */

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

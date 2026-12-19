/**
 * Holds the page's scroll still while a modal overlay is open. Every overlay that holds it adds to a count per document,
 * and the root's own `overflow` and padding are put back when the last one lets go, so two open dialogs do not
 * restore each other's half-held state.
 */

/** What the page's root had before the scroll was held, by document. */
const locks = new Map<Document, { count: number; overflow: string; paddingRight: string }>()

export function holdScroll(doc: Document): void {
  const held = locks.get(doc)
  if (held !== undefined) {
    held.count++
    return
  }
  const root = doc.documentElement
  const win = doc.defaultView
  const gap = win === null ? 0 : win.innerWidth - root.clientWidth
  locks.set(doc, { count: 1, overflow: root.style.overflow, paddingRight: root.style.paddingRight })
  // The scrollbar goes with the scroll: its width is kept as padding, so the page does not move.
  if (gap > 0 && win !== null) root.style.paddingRight = `calc(${win.getComputedStyle(root).paddingRight} + ${gap}px)`
  root.style.overflow = 'hidden'
}

export function releaseScroll(doc: Document): void {
  const held = locks.get(doc)
  if (held === undefined) return
  held.count--
  if (held.count > 0) return
  locks.delete(doc)
  const root = doc.documentElement
  root.style.overflow = held.overflow
  root.style.paddingRight = held.paddingRight
  if (root.getAttribute('style') === '') root.removeAttribute('style')
}

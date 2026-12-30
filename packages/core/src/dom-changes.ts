/** Which changes of the DOM behind a glass (dom-backdrop.ts) its picture shows nothing of. */

/** What marks the page picture's own nodes (OWN in page-picture/shared.ts). */
const PICTURE = '[data-page-picture]'

const isOwn = (node: Node): boolean => node instanceof Element && node.matches(PICTURE)

/** Whether a change is to a picture of the page (this one's or another's), or is one coming or going. */
function isPicture(record: MutationRecord): boolean {
  if (isOwn(record.target)) return true
  const moved = [...record.addedNodes, ...record.removedNodes]
  return record.type === 'childList' && moved.every((node) => isOwn(node))
}

/**
 * Whether a change is a glass's canvas given a drawing buffer (its `width` or `height`): a glass at rest is drawn once
 * more into a new one (pictures.ts) and shows what it did. Heard as a change, two such glasses had each other painted
 * again for ever, every half second. (What a glass comes to show that is new, `redrawn` says.)
 */
function isBuffer(record: MutationRecord): boolean {
  const { target, attributeName } = record
  return (
    (attributeName === 'width' || attributeName === 'height') &&
    target instanceof HTMLCanvasElement &&
    'glassCanvas' in target.dataset
  )
}

/** Whether a change is in what no picture shows: a popup that grows out of its button writes on both, on every frame. */
function isSkipped({ target }: MutationRecord): boolean {
  return target instanceof Element && target.closest('[data-glass-skip]') !== null
}

/** Whether a change is the lens of tabs taking its canvas along (tabs-glass.ts) on a frame it is out. (That it comes out, and is in again, the tab list's own attributes say.) */
const isLens = ({ target, attributeName }: MutationRecord): boolean =>
  attributeName === 'style' && target instanceof HTMLCanvasElement && 'glassLens' in target.dataset

/** Whether a change changes nothing that a glass shows of the page. */
export const isNothing = (record: MutationRecord): boolean =>
  isPicture(record) || isBuffer(record) || isLens(record) || isSkipped(record)

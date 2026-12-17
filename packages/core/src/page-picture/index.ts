/**
 * A picture of the page, for page effects: the viewport as it is now, as a canvas or an ImageData
 * that a glass takes as its backdrop (`createGlass(el, { backdrop: picture.source })`). Opt-in: import
 * it from `@skylence-ai/liquidglass/page-picture`; the core bundle has none of it.
 *
 * Which engine draws it is asked of the browser's features, and how is measured per take, never
 * read from its name. Where the browser draws elements into a canvas (HTML-in-canvas, Chromium) a
 * clone of the page is drawn, about 3.5 ms, one frame later. Elsewhere dom-snapshot paints it
 * (Liquid Glass UI's, patched: see NOTICE): at device resolution (2 at most) when that fits a frame,
 * else over two frames, else at scale 1.
 */

import { HtmlInCanvas, hasHtmlInCanvas } from './html-in-canvas.ts'
import { OWN, type PagePicture, type Producer } from './shared.ts'
import { Snapshot } from './snapshot.ts'

export type { PagePicture } from './shared.ts'

export type PagePictureOptions = {
  /** Elements left out of the picture (with what they hold): the effect's own nodes, say. */
  skip?: ((element: Element) => boolean) | undefined
  /** An image or SVG of the page arrived after a dom-snapshot picture was taken: take it again. */
  onStale?: (() => void) | undefined
}

export type PagePictures = {
  /** A picture of the viewport now. The same canvas (or a new ImageData) each take: the last one is current. */
  take(): Promise<PagePicture>
  /**
   * A part of the viewport changed (CSS px, as getBoundingClientRect gives): the last picture is
   * drawn again there, in place. Then tell the glass: `redrawBackdrop(picture.source)`.
   */
  retake(box: DOMRectReadOnly): Promise<void>
  /** Takes the canvases out of the page and gives back what the pictures hold. Safe to call twice. */
  dispose(): void
}

/** Pictures of the page in `doc` (default: this document). */
const isOwn = (element: Element): boolean => element.hasAttribute(OWN)

export function createPagePicture(options: PagePictureOptions = {}, doc: Document = document): PagePictures {
  const win = doc.defaultView
  if (win === null) throw new Error('page-picture: the document has no window')
  const own = isOwn
  const { skip: theirs, onStale } = options
  const skip = theirs === undefined ? own : (element: Element): boolean => own(element) || theirs(element)
  const producer: Producer = hasHtmlInCanvas()
    ? new HtmlInCanvas(doc, win, skip)
    : new Snapshot(doc, win, { skip, onStale })
  return {
    take: () => producer.take(),
    retake: (box) => producer.retake({ left: box.left, top: box.top, right: box.right, bottom: box.bottom }),
    dispose: () => {
      producer.dispose()
    },
  }
}

/** What the page-picture producers share: their canvases and the page's own colour. */

/** A picture, as `take` gives it (index.ts). */
export type PagePicture = {
  /** The picture: a canvas in the page (fixed, hidden, viewport-sized) or an ImageData of the viewport. */
  readonly source: HTMLCanvasElement | ImageData
  /** Its pixels per CSS px. */
  readonly scale: number
  readonly engine: 'html-in-canvas' | 'dom-snapshot'
}

/** A part of the viewport, in CSS px. */
export type Region = { left: number; top: number; right: number; bottom: number }

/** One way of picturing the page (html-in-canvas.ts, snapshot.ts). */
export type Producer = {
  take(): Promise<PagePicture>
  retake(region: Region): Promise<void>
  dispose(): void
}

/** What every producer leaves out: its own nodes, and what the caller says. */
export type Skip = (element: Element) => boolean

/** The attribute on the producers' own nodes. */
export const OWN = 'data-page-picture'

/**
 * A canvas for pictures, in the page so that a glass finds where it is (its box is the viewport),
 * hidden and out of the way.
 */
export function pictureCanvas(doc: Document): HTMLCanvasElement {
  const canvas = doc.createElement('canvas')
  canvas.setAttribute(OWN, '')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText =
    'position:fixed;left:0;top:0;margin:0;border:0;padding:0;visibility:hidden;pointer-events:none;z-index:-2147483647'
  doc.body.append(canvas)
  return canvas
}

/**
 * Sizes `canvas` to the viewport at `scale` device px per CSS px, for a picture that is about to be taken. It is put back on a
 * page whose body was swapped since (a router's, Astro's among them): off the page it gets no paint event and has no box.
 */
export function fit(canvas: HTMLCanvasElement, win: Window, scale: number): void {
  if (!canvas.isConnected) win.document.body.append(canvas)
  const width = Math.round(win.innerWidth * scale)
  const height = Math.round(win.innerHeight * scale)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  canvas.style.width = `${win.innerWidth}px`
  canvas.style.height = `${win.innerHeight}px`
}

/** Whether a computed colour has no alpha at all. (An opaque one may end in a 0 too: `rgb(0, 0, 0)`.) */
const clear = (colour: string): boolean => /^rgba\(.*,\s*0\)$|\/\s*0\)$/u.test(colour)

/** The page's own colour, under everything: the body's background, else the root's, else white. */
export function pageColour(doc: Document, win: Window): string {
  for (const element of [doc.body, doc.documentElement]) {
    const colour = win.getComputedStyle(element).backgroundColor
    if (colour !== '' && colour !== 'transparent' && !clear(colour)) return colour
  }
  return '#fff'
}

/** The next frame. */
export function frame(win: Window): Promise<number> {
  return new Promise((resolve) => {
    win.requestAnimationFrame(resolve)
  })
}

/** `region` within the viewport, or null where none of it is. */
export function inView(region: Region, win: Window): Region | null {
  const left = Math.max(0, Math.floor(region.left))
  const top = Math.max(0, Math.floor(region.top))
  const right = Math.min(win.innerWidth, Math.ceil(region.right))
  const bottom = Math.min(win.innerHeight, Math.ceil(region.bottom))
  return right > left && bottom > top ? { left, top, right, bottom } : null
}

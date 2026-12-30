/**
 * Pictures from HTML-in-canvas (Chromium): a clone of the page inside a `<canvas layoutsubtree>`,
 * drawn with drawElementImage on the canvas's next paint event, at the device's resolution (2 at
 * most). A cloned canvas has no pixels: each canvas of the page (the glass's own among them) is
 * copied into its clone, and lifted with translateZ(0), without which Chromium 160 clips a canvas
 * in a drawable subtree to the subtree's top left corner.
 */

import {
  fit,
  inView,
  OWN,
  pageColour,
  pictureCanvas,
  type PagePicture,
  type Producer,
  type Region,
  type Skip,
} from './shared.ts'

/** How long a paint event may take to come, in ms, before a take gives up. */
const PAINT_WAIT_MS = 2000

type Drawing = CanvasRenderingContext2D & {
  drawElementImage(element: Element, dx: number, dy: number, dw: number, dh: number): void
}
type Paintable = HTMLCanvasElement & { requestPaint(): void; onpaint: ((event: Event) => void) | null }

const paintable = (canvas: HTMLCanvasElement): canvas is Paintable => 'requestPaint' in canvas
const drawing = (ctx: CanvasRenderingContext2D): ctx is Drawing => 'drawElementImage' in ctx

/** Whether the browser draws elements into a canvas (`drawElementImage`): a feature, never a browser's name. */
export function hasHtmlInCanvas(): boolean {
  return 'drawElementImage' in CanvasRenderingContext2D.prototype && 'requestPaint' in HTMLCanvasElement.prototype
}

export class HtmlInCanvas implements Producer {
  readonly #doc: Document
  readonly #win: Window
  readonly #skip: Skip
  readonly #canvas: Paintable
  readonly #ctx: Drawing
  /** Where the page is cloned: a document with no window, so that no custom element runs there. */
  readonly #inert: Document
  /** Draws run one after another: they share the canvas's one paint event. */
  #queue: Promise<unknown> = Promise.resolve()
  /** The draw waiting for its paint event, so that dispose can end it. */
  #waiting: { timer: number; reject: (error: Error) => void } | null = null
  #scale = 1
  #disposed = false

  constructor(doc: Document, win: Window, skip: Skip) {
    this.#doc = doc
    this.#win = win
    this.#skip = skip
    this.#inert = doc.implementation.createHTMLDocument('')
    const canvas = pictureCanvas(doc)
    canvas.setAttribute('layoutsubtree', '')
    canvas.setAttribute('content', 'drawable')
    const ctx = canvas.getContext('2d')
    if (!paintable(canvas) || ctx === null || !drawing(ctx)) throw new Error('page-picture: no html-in-canvas')
    this.#canvas = canvas
    this.#ctx = ctx
  }

  async take(): Promise<PagePicture> {
    if (this.#disposed) throw new Error('page-picture: disposed')
    await this.#draw(null)
    return { source: this.#canvas, scale: this.#scale, engine: 'html-in-canvas' }
  }

  async retake(region: Region): Promise<void> {
    const within = inView(region, this.#win)
    if (within !== null) await this.#draw(within)
  }

  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    const waiting = this.#waiting
    this.#waiting = null
    if (waiting !== null) {
      this.#win.clearTimeout(waiting.timer)
      waiting.reject(new Error('page-picture: disposed'))
    }
    this.#canvas.onpaint = null
    this.#canvas.replaceChildren()
    this.#canvas.width = 0
    this.#canvas.height = 0
    this.#canvas.remove()
  }

  /** A draw, after the ones before it: all of the viewport (a take), or `region`. */
  #draw(region: Region | null): Promise<void> {
    const drawn = this.#queue.then(() => this.#drawNow(region))
    this.#queue = drawn.catch(() => null)
    return drawn
  }

  /** Clones the page into the canvas and draws it there on the next paint event. */
  async #drawNow(region: Region | null): Promise<void> {
    if (this.#disposed) throw new Error('page-picture: disposed')
    if (region === null) {
      this.#scale = Math.min(2, Math.max(1, this.#win.devicePixelRatio))
      fit(this.#canvas, this.#win, this.#scale)
    }
    const host = this.#clone()
    this.#canvas.replaceChildren(host)
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = this.#win.setTimeout(() => {
          this.#waiting = null
          reject(new Error('page-picture: no paint event'))
        }, PAINT_WAIT_MS)
        this.#waiting = { timer, reject }
        this.#canvas.onpaint = () => {
          this.#win.clearTimeout(timer)
          this.#waiting = null
          this.#canvas.onpaint = null
          try {
            this.#paint(host, region)
            resolve()
          } catch (error) {
            reject(error instanceof Error ? error : new Error(String(error)))
          }
        }
        this.#canvas.requestPaint()
      })
    } finally {
      this.#canvas.replaceChildren()
    }
  }

  #paint(host: HTMLElement, region: Region | null): void {
    const ctx = this.#ctx
    const s = this.#scale
    const win = this.#win
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (region !== null) {
      ctx.beginPath()
      ctx.rect(region.left * s, region.top * s, (region.right - region.left) * s, (region.bottom - region.top) * s)
      ctx.clip()
    }
    ctx.fillStyle = pageColour(this.#doc, win)
    ctx.fillRect(0, 0, this.#canvas.width, this.#canvas.height)
    ctx.drawElementImage(host, 0, 0, host.offsetWidth * s, host.offsetHeight * s)
    ctx.restore()
  }

  /**
   * A clone of the body's content, as wide as the viewport and kept apart by the body's margins,
   * less what is skipped; its canvases hold the pixels of the page's.
   */
  #clone(): HTMLElement {
    const doc = this.#doc
    const body = doc.body
    const margins = this.#win.getComputedStyle(body)
    // The viewport, clipped: only what is in view is drawn (a page-tall clone cost more to draw).
    const host = doc.createElement('div')
    host.setAttribute('drawable', '')
    host.style.cssText = `position:relative;overflow:hidden;width:${this.#win.innerWidth}px;height:${this.#win.innerHeight}px;visibility:visible`
    // The page in it, moved by the scroll: placed like the initial containing block and as tall as
    // the page, so that what is positioned absolutely lands alike and a body of no height still draws.
    const content = doc.createElement('div')
    content.style.cssText = `position:absolute;left:${-this.#win.scrollX}px;top:${-this.#win.scrollY}px;width:${this.#win.innerWidth}px;min-height:${doc.documentElement.scrollHeight}px;box-sizing:border-box;display:flow-root;padding:${margins.marginTop} ${margins.marginRight} ${margins.marginBottom} ${margins.marginLeft}`
    host.append(content)
    const canvases: [HTMLCanvasElement, HTMLCanvasElement][] = []
    for (const child of body.childNodes) {
      if (child instanceof HTMLScriptElement || (child instanceof Element && child.hasAttribute(OWN))) continue
      // Cloned where no custom element is defined, so that none is constructed for the picture.
      const copy = this.#inert.importNode(child, true)
      // In a fragment, so that a copy replaced whole (a custom element) is replaced in place.
      const holder = this.#inert.createDocumentFragment()
      holder.append(copy)
      if (child instanceof Element && copy instanceof Element) canvases.push(...this.#prepare(child, copy))
      content.append(holder)
    }
    for (const [from, to] of canvases) copyCanvas(from, to)
    return host
  }

  /**
   * Makes `copy` safe to put in the page and hides what is skipped: a radio keeps out of the page's
   * radio groups (no name, no form), and a custom element becomes a plain element of the same
   * display, so that the page's own does not run again (its shadow content is not pictured).
   * Returns each canvas with its clone, to copy once the clone is in the page.
   */
  #prepare(original: Element, copy: Element): [HTMLCanvasElement, HTMLCanvasElement][] {
    const originals = [original, ...original.querySelectorAll('*')]
    const copies = [copy, ...copy.querySelectorAll('*')]
    const fixed: Element[] = []
    const custom: [Element, Element][] = []
    const canvases: [HTMLCanvasElement, HTMLCanvasElement][] = []
    for (const [i, from] of originals.entries()) {
      const to = copies[i]
      if (to === undefined) continue
      const skipped = this.#skip(from)
      if (skipped) {
        if (this.#win.getComputedStyle(from).position === 'fixed') fixed.push(to)
        else hide(to)
      }
      if (from instanceof HTMLCanvasElement && to instanceof HTMLCanvasElement) {
        if (!skipped) canvases.push([from, to])
      } else if (to instanceof HTMLInputElement && to.type === 'radio') {
        to.removeAttribute('name')
        to.removeAttribute('form')
      } else if (this.#win.customElements.get(from.localName) !== undefined) custom.push([from, to])
    }
    // A fixed box (an effect's own layers) takes no room among the others: it need not be on the page twice.
    for (const element of fixed) element.remove()
    for (const [from, to] of custom) {
      const plain = this.#inert.createElement('div')
      for (const { name, value } of to.attributes) plain.setAttribute(name, value)
      plain.append(...to.childNodes)
      if (plain instanceof HTMLElement) plain.style.display = this.#win.getComputedStyle(from).display
      to.replaceWith(plain)
    }
    return canvases
  }
}

/**
 * Takes `copy` out of the picture and leaves its box in the layout, so that what is around it stays
 * where it is on the page (#228).
 */
function hide(copy: Element): void {
  // What it frames is not loaded a second time: a frame's box does not depend on it.
  for (const frame of copy.matches('iframe') ? [copy] : copy.querySelectorAll('iframe')) {
    frame.removeAttribute('src')
    frame.removeAttribute('srcdoc')
  }
  if (!(copy instanceof HTMLElement || copy instanceof SVGElement)) return
  // Opacity too: something in it may be visible in its own right.
  copy.style.setProperty('visibility', 'hidden', 'important')
  copy.style.setProperty('opacity', '0', 'important')
  // It may be named in a view transition (what a sweep keeps is), where a name may be there once.
  copy.style.setProperty('view-transition-name', 'none', 'important')
}

function copyCanvas(from: HTMLCanvasElement, to: HTMLCanvasElement): void {
  to.style.transform = 'translateZ(0)'
  if (from.width === 0 || from.height === 0) return
  to.width = from.width
  to.height = from.height
  try {
    to.getContext('2d')?.drawImage(from, 0, 0)
  } catch {
    // A canvas that cannot be read (tainted, or a context of another kind lost): left blank.
  }
}

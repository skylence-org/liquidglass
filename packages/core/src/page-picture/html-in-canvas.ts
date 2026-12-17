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
  #scale = 1
  #disposed = false

  constructor(doc: Document, win: Window, skip: Skip) {
    this.#doc = doc
    this.#win = win
    this.#skip = skip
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
    this.#scale = Math.min(2, Math.max(1, this.#win.devicePixelRatio))
    fit(this.#canvas, this.#win, this.#scale)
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
    this.#canvas.onpaint = null
    this.#canvas.replaceChildren()
    this.#canvas.width = 0
    this.#canvas.height = 0
    this.#canvas.remove()
  }

  /** Clones the page into the canvas and draws it there on the next paint event: all of it, or `region`. */
  async #draw(region: Region | null): Promise<void> {
    if (this.#disposed) throw new Error('page-picture: disposed')
    const host = this.#clone()
    this.#canvas.replaceChildren(host)
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = this.#win.setTimeout(() => {
          reject(new Error('page-picture: no paint event'))
        }, PAINT_WAIT_MS)
        this.#canvas.onpaint = () => {
          this.#win.clearTimeout(timer)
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
    for (const child of body.childNodes) {
      if (child instanceof HTMLScriptElement || (child instanceof Element && child.hasAttribute(OWN))) continue
      const copy = child.cloneNode(true)
      if (child instanceof Element && copy instanceof Element) this.#prepare(child, copy)
      content.append(copy)
    }
    return host
  }

  /** Copies each canvas of `original` into its clone in `copy`, then takes out what is skipped. */
  #prepare(original: Element, copy: Element): void {
    const originals = [original, ...original.querySelectorAll('*')]
    const copies = [copy, ...copy.querySelectorAll('*')]
    const skipped: Element[] = []
    for (const [i, from] of originals.entries()) {
      const to = copies[i]
      if (to === undefined) continue
      if (this.#skip(from)) skipped.push(to)
      else if (from instanceof HTMLCanvasElement && to instanceof HTMLCanvasElement) copyCanvas(from, to)
    }
    for (const element of skipped) element.remove()
  }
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

/**
 * Pictures from dom-snapshot (dom-snapshot.ts), where the browser has no html-in-canvas: at the
 * device's resolution (2 at most), and kept within a frame's budget by measurement, never by
 * engine: the top half is painted first and timed; past BAND_MS a take at scale 2 finishes at
 * scale 1, past ONE_FRAME_MS the bottom half waits for the next frame. Between the halves the page may scroll or
 * change: then the top half is painted again before the picture is handed over, so it never tears.
 * The picture is handed over as the canvas, or as its bytes (an ImageData) where the browser reads
 * a canvas back slowly when WebGL uploads it.
 */

import { clearCaches, drawDom } from './dom-snapshot.ts'
import {
  fit,
  frame,
  inView,
  pageColour,
  pictureCanvas,
  type PagePicture,
  type Producer,
  type Region,
  type Skip,
} from './shared.ts'

/** Past this, in ms, the top half took too long: the take finishes at scale 1. */
export const BAND_MS = 8
/** Under this, in ms, the top half was cheap: the bottom half is painted in the same frame. */
export const ONE_FRAME_MS = 2

/**
 * Whether WebGL uploads a 2D canvas by reading it back the slow way (WebKit, bug 294602: 12-13 ms
 * at scale 2), while getImageData is fast there (shared memory, bug 223732): asked of the engine's
 * CSS features, as tier.ts asks them.
 */
export function readsBackSlowly(): boolean {
  return CSS.supports('-webkit-backdrop-filter', 'none') && !CSS.supports('-moz-appearance', 'none')
}

export type SnapshotOptions = {
  skip: Skip
  onStale: (() => void) | undefined
  /** Hand over bytes (an ImageData) instead of the canvas. Default: readsBackSlowly. */
  bytes?: boolean | undefined
  /** The clock bands are timed by (tests). */
  now?: (() => number) | undefined
}

export class Snapshot implements Producer {
  readonly #doc: Document
  readonly #win: Window
  readonly #options: SnapshotOptions
  readonly #bytes: boolean
  readonly #now: () => number
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D
  readonly #observer: MutationObserver
  #scale = 1
  #picture: ImageData | null = null
  #mutated = false
  #disposed = false
  #queue: Promise<unknown> = Promise.resolve()

  constructor(doc: Document, win: Window, options: SnapshotOptions) {
    this.#doc = doc
    this.#win = win
    this.#options = options
    this.#bytes = options.bytes ?? readsBackSlowly()
    this.#now = options.now ?? (() => win.performance.now())
    this.#canvas = pictureCanvas(doc)
    // Not willReadFrequently: a canvas kept in memory for reading paints slower (spike 2: 8.7 ms on the realistic page in WebKit).
    const ctx = this.#canvas.getContext('2d')
    if (ctx === null) throw new Error('page-picture: no 2D canvas')
    this.#ctx = ctx
    this.#observer = new MutationObserver((records) => {
      if (records.some((record) => this.#pictured(record.target))) this.#mutated = true
    })
  }

  /** A picture of the viewport, after the takes before it: they share the canvas and the observer. */
  take(): Promise<PagePicture> {
    const taken = this.#queue.then(() => this.#observed())
    this.#queue = taken.catch(() => null)
    return taken
  }

  async #observed(): Promise<PagePicture> {
    if (this.#disposed) throw new Error('page-picture: disposed')
    // What changes the page is heard during a take only, between its halves.
    this.#mutated = false
    this.#observer.observe(this.#doc.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    })
    try {
      return await this.#take()
    } finally {
      this.#observer.disconnect()
    }
  }

  async #take(): Promise<PagePicture> {
    const win = this.#win
    const scale = Math.min(2, Math.max(1, win.devicePixelRatio))
    const width = win.innerWidth
    const height = win.innerHeight
    const top = { left: 0, top: 0, right: width, bottom: Math.ceil(height / 2) }
    const bottom = { left: 0, top: top.bottom, right: width, bottom: height }
    this.#scale = scale
    fit(this.#canvas, win, scale)
    const scroll = [win.scrollX, win.scrollY]
    const start = this.#now()
    this.#paint(top)
    const spent = this.#now() - start
    if (spent > BAND_MS && scale > 1) {
      // Too slow for this page at this scale: this take finishes at scale 1.
      this.#scale = 1
      fit(this.#canvas, win, 1)
      this.#paint({ left: 0, top: 0, right: width, bottom: height })
      return this.#handOver()
    }
    if (spent > ONE_FRAME_MS) await frame(win)
    if (this.#disposed) throw new Error('page-picture: disposed')
    this.#paint(bottom)
    if (this.#observer.takeRecords().some((record) => this.#pictured(record.target))) this.#mutated = true
    // The page scrolled or changed between the halves: the top half again, so they match.
    if (this.#mutated || win.scrollX !== scroll[0] || win.scrollY !== scroll[1]) this.#paint(top)
    return this.#handOver()
  }

  retake(region: Region): Promise<void> {
    if (this.#disposed) return Promise.reject(new Error('page-picture: disposed'))
    const within = inView(region, this.#win)
    if (within === null) return Promise.resolve()
    this.#paint(within)
    const picture = this.#picture
    if (picture !== null) {
      const s = this.#scale
      const x = Math.floor(within.left * s)
      const y = Math.floor(within.top * s)
      const w = Math.min(picture.width, Math.ceil(within.right * s)) - x
      const h = Math.min(picture.height, Math.ceil(within.bottom * s)) - y
      const part = this.#ctx.getImageData(x, y, w, h).data
      for (let row = 0; row < h; row++) {
        picture.data.set(part.subarray(row * w * 4, (row + 1) * w * 4), ((y + row) * picture.width + x) * 4)
      }
    }
    return Promise.resolve()
  }

  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    this.#observer.disconnect()
    this.#picture = null
    this.#canvas.width = 0
    this.#canvas.height = 0
    this.#canvas.remove()
    clearCaches()
  }

  /** Paints `region` of the viewport (CSS px) at the current scale, over the page's colour. */
  #paint(region: Region): void {
    const ctx = this.#ctx
    const s = this.#scale
    ctx.save()
    ctx.setTransform(s, 0, 0, s, 0, 0)
    ctx.beginPath()
    ctx.rect(region.left, region.top, region.right - region.left, region.bottom - region.top)
    ctx.clip()
    ctx.fillStyle = pageColour(this.#doc, this.#win)
    ctx.fillRect(region.left, region.top, region.right - region.left, region.bottom - region.top)
    drawDom(ctx, this.#doc.body, {
      origin: { left: 0, top: 0 },
      region,
      skip: this.#options.skip,
      ...(this.#options.onStale === undefined ? {} : { onStale: this.#options.onStale }),
    })
    ctx.restore()
  }

  #handOver(): PagePicture {
    const canvas = this.#canvas
    const scale = this.#scale
    if (!this.#bytes) return { source: canvas, scale, engine: 'dom-snapshot' }
    this.#picture = this.#ctx.getImageData(0, 0, canvas.width, canvas.height)
    return { source: this.#picture, scale, engine: 'dom-snapshot' }
  }

  /** Whether a change to `node` shows in the picture: not in the producer's own nodes, nor in what is skipped. */
  #pictured(node: Node): boolean {
    for (let at = node instanceof Element ? node : node.parentElement; at !== null; at = at.parentElement) {
      if (this.#options.skip(at)) return false
    }
    return true
  }
}

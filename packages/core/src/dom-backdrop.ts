/**
 * A selector as the backdrop, as Liquid Glass UI's GlassLayer takes it (its `backdrop` prop): the glass refracts what
 * the DOM holds behind it, the content of the closest ancestor that matches, or of the body where none does. So the
 * glass beside it shows in it (their date reel's chips), drawn glass as the canvases it is.
 *
 * The picture is the page picture's (page-picture/): its hidden canvas, fixed in the page, and its painter of elements
 * (dom-snapshot.ts, a chunk of its own that loads when first asked for), painted here over this glass and what its rim
 * reaches, not over the viewport. It is painted again when something may have changed it: the ancestor's subtree, a
 * transition or an animation that ends in it, other glass in it drawing something new, a resize or a change of theme. A
 * scroll moves the picture with the page (dom-shot.ts): it is painted again when the scroll is over, and on the way where
 * the glass leaves it, or something behind the glass stays on screen. While CSS moves the glass it is painted again
 * whenever the glass leaves it (or, where the DOM behind it moves too, on every frame of that). That is at most once a
 * frame, nothing on a page at rest (`live`: on every frame), and nothing while the glass is off screen. Two such glasses in each other's picture are each painted once more for the
 * other, and no further (`echoes`). It does not see what changes without any of these, such as a playing video or a
 * canvas of your own: take `live` for those.
 */

import { attachBackdrop } from './backdrop.ts'
import { echoes, listen, redrawBackdrop, redrawn, type BackdropOptions } from './canvas.ts'
import { followCss } from './css-motion.ts'
import { ahead, onScreen, regionOf, Shot, STILL, within, type Found, type Way } from './dom-shot.ts'
import { loadPainter } from './slide-picture.ts'
import { surfaceOf, watchTheme } from './styles.ts'
import type { BackdropSource } from './webgl.ts'

/**
 * The webgl2 tier over a backdrop: a picture to draw from (null: none, for tinted glass), or a selector for the DOM
 * behind the glass. Returns what takes it off, or null (no WebGL2).
 */
export function attachAnyBackdrop(
  element: HTMLElement,
  source: BackdropSource | string | null,
  options: BackdropOptions,
): (() => void) | null {
  return typeof source === 'string'
    ? attachDomBackdrop(element, source, options)
    : attachBackdrop(element, source, options)
}

function attachDomBackdrop(element: HTMLElement, selector: string, options: BackdropOptions): (() => void) | null {
  const doc = element.ownerDocument
  const win = doc.defaultView
  if (win === null) return null
  const root = element.closest<HTMLElement>(selector) ?? doc.body
  const canvas = pictureCanvas(doc)
  const off = attachBackdrop(element, canvas, options)
  if (off === null) {
    canvas.remove()
    return null
  }
  const kept = new Kept(element, root, canvas, win, options.live)
  return () => {
    kept.stop()
    off()
    canvas.remove()
  }
}

/** What marks the page picture's own nodes (OWN in page-picture/shared.ts). */
const PICTURE = '[data-page-picture]'

/**
 * The page picture's canvas (pictureCanvas in page-picture/shared.ts), not imported from there: a module both entries
 * use becomes a chunk of its own, which the main one would then import at once. No size until painted.
 */
function pictureCanvas(doc: Document): HTMLCanvasElement {
  const canvas = doc.createElement('canvas')
  canvas.dataset['pagePicture'] = ''
  canvas.dataset['glassBackdrop'] = ''
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText =
    'position:fixed;left:0;top:0;margin:0;border:0;padding:0;visibility:hidden;pointer-events:none;z-index:-2147483647'
  canvas.width = 0
  doc.body.append(canvas)
  return canvas
}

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

type Painter = Awaited<ReturnType<typeof loadPainter>>

/**
 * Whether the picture still holds what lies behind the glass once CSS has moved it: it covers the glass where it is now,
 * and what moved (`movers`) is the glass alone, or something beside `root`, so that what it pictures has not moved.
 */
function holds(canvas: HTMLElement, element: HTMLElement, root: HTMLElement, movers: readonly Element[]): boolean {
  if (movers.some((mover) => mover !== element && (root.contains(mover) || mover.contains(root)))) return false
  const needs = regionOf(element, 0)
  return needs === null || within(needs, canvas.getBoundingClientRect())
}

/**
 * Paints `root` behind the glass `element` into `canvas`; `changed`: for a change of the page, not only of other glass in
 * the picture; `gone`: how far the glass goes over the page (dom-shot.ts, `ahead`). Null for glass off screen: what changed waits for the scroll, or whatever else is
 * heard, that brings it back. (A page that scrolls asked for a picture of every such glass on every frame, wherever it was.)
 */
function paintBehind(
  painter: Painter,
  element: HTMLElement,
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  { win, changed, gone, onStale }: { win: Window; changed: boolean; gone: Way; onStale: () => void },
): Shot | null {
  const near = regionOf(element)
  const ctx = canvas.getContext('2d')
  if (ctx === null || near === null || !onScreen(near, win)) return null
  if (changed) echoes.delete(canvas)
  else echoes.add(canvas)
  const region = ahead(near, gone)
  const { left, top } = region
  const width = region.right - left
  const height = region.bottom - top
  const scale = Math.min(2, Math.max(1, win.devicePixelRatio))
  Object.assign(canvas.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
    translate: '',
  })
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const [r, g, b] = surfaceOf(root, win)
  ctx.fillStyle = `rgb(${r * 255} ${g * 255} ${b * 255})`
  ctx.fillRect(0, 0, width, height)
  const skip = (el: Element): boolean => el === element || el.matches('[data-glass-skip]')
  const found: Found = { pinned: [], touched: false, loose: false }
  painter.paint(ctx, root, { origin: region, region, pinnedIn: near, skip, onStale, found })
  redrawBackdrop(canvas)
  return new Shot(root, element, near, found)
}

/**
 * Calls `dirty` for whatever may change what `root` shows behind `element`, `echo` for other glass in it drawn again, and
 * `scrolled` when the page has scrolled with all of `root`. Returns what stops.
 */
function watch(
  element: HTMLElement,
  root: HTMLElement,
  win: Window,
  { dirty, echo, scrolled }: Record<'dirty' | 'echo' | 'scrolled', () => void>,
): () => void {
  const mutations = new MutationObserver((records) => {
    // (What the glass writes on itself is not in the picture.)
    if (records.some((record) => !element.contains(record.target) && !isPicture(record) && !isBuffer(record))) dirty()
  })
  mutations.observe(root, { subtree: true, childList: true, attributes: true, characterData: true })
  const resize = new ResizeObserver(dirty)
  resize.observe(root)
  resize.observe(element)
  const hear = (glass: HTMLCanvasElement): void => {
    if (root.contains(glass) && !element.contains(glass)) echo()
  }
  redrawn.add(hear)
  const passive = { capture: true, passive: true }
  const offs = [
    listen(
      win,
      'scroll',
      ({ target }) => {
        // (A box in `root` that scrolls, or `root` itself, moves a part of what is pictured.)
        if (target instanceof Element && root.contains(target)) dirty()
        else scrolled()
      },
      passive,
    ),
    listen(win, 'resize', dirty, passive),
    listen(root, 'transitionend', dirty, passive),
    listen(root, 'animationend', dirty, passive),
    listen(root, 'input', dirty, passive),
    watchTheme(element.ownerDocument, win, dirty),
  ]
  return () => {
    mutations.disconnect()
    resize.disconnect()
    redrawn.delete(hear)
    for (const off of offs) off()
  }
}

/** A page that has not scrolled for this long has come to rest, in ms. */
const SETTLED_MS = 120

/** Keeps `root` behind `element` painted in `canvas`: now, and whenever it may have changed, until `stop`. */
class Kept {
  readonly #element: HTMLElement
  readonly #root: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #win: Window
  readonly #live: boolean
  readonly #offs: (() => void)[]
  #painter: Painter | undefined
  #frame = 0
  #settled = 0
  #stopped = false
  /** The page changed since the last paint, not only other glass in the picture. */
  #changed = false
  #shot: Shot | null = null

  constructor(element: HTMLElement, root: HTMLElement, canvas: HTMLCanvasElement, win: Window, live: boolean) {
    this.#element = element
    this.#root = root
    this.#canvas = canvas
    this.#win = win
    this.#live = live
    this.#offs = [
      watch(element, root, win, { dirty: this.#dirty, echo: this.#schedule, scrolled: this.#scrolled }),
      followCss(element, win, this.#moved),
    ]
    loadPainter().then(
      (loaded) => {
        this.#painter = loaded
        this.#dirty()
      },
      // (A chunk that does not load leaves the glass on the tier below.)
      () => {},
    )
  }

  stop(): void {
    this.#stopped = true
    this.#win.cancelAnimationFrame(this.#frame)
    this.#win.clearTimeout(this.#settled)
    for (const off of this.#offs) off()
  }

  readonly #schedule = (): void => {
    if (this.#frame !== 0 || this.#stopped || this.#painter === undefined) return
    this.#frame = this.#win.requestAnimationFrame(() => {
      this.#paint()
    })
  }

  readonly #dirty = (): void => {
    this.#changed = true
    this.#schedule()
  }

  /** `gone`: how far the glass goes over the page (dom-shot.ts, `ahead`). */
  #paint(gone: Way = STILL): void {
    this.#win.cancelAnimationFrame(this.#frame)
    this.#frame = 0
    if (this.#painter !== undefined) {
      const changed = this.#changed
      const shot = paintBehind(this.#painter, this.#element, this.#root, this.#canvas, {
        win: this.#win,
        changed,
        gone,
        onStale: this.#dirty,
      })
      if (shot !== null) {
        this.#shot = shot
        this.#changed = false
      }
    }
    // (Back on the page it is measured again, which asks for the next one.)
    if (this.#live && this.#element.isConnected) this.#schedule()
  }

  /** CSS moves the glass: painted now, not on the next frame, since the glass is drawn from it on this one. */
  readonly #moved = (movers: readonly Element[]): void => {
    if (holds(this.#canvas, this.#element, this.#root, movers)) return
    this.#changed = true
    this.#paint()
  }

  /** The page scrolled: its picture goes with it, or is painted now where that does not do, and once more at the end. */
  readonly #scrolled = (): void => {
    this.#win.clearTimeout(this.#settled)
    this.#settled = this.#win.setTimeout(this.#dirty, SETTLED_MS)
    const gone = this.#shot === null ? STILL : this.#shot.follow(this.#canvas, this.#element)
    if (gone === null && !this.#changed) return
    this.#changed = true
    this.#paint(gone ?? STILL)
  }
}

/**
 * A selector as the backdrop, as Liquid Glass UI's GlassLayer takes it (its `backdrop` prop): the glass refracts what
 * the DOM holds behind it, the content of the closest ancestor that matches, or of the body where none does. So the
 * glass beside it shows in it (their date reel's chips), drawn glass as the canvases it is.
 *
 * The picture is the page picture's (page-picture/): its hidden canvas, fixed in the page, and its painter of elements
 * (dom-snapshot.ts, a chunk of its own that loads when first asked for), painted here over this glass and what its rim
 * reaches, not over the viewport. It is painted again when something may have changed it: the ancestor's subtree, a
 * transition or an animation that ends in it, other glass in it drawing something new, a scroll, a resize or a change of
 * theme; and, while CSS moves the glass, whenever it leaves what the picture covers (or, where the DOM behind it moves
 * too, on every frame of that). That is at most once a frame, nothing on a page at rest (`live`: on every frame), and
 * nothing while the glass is off screen. Two such glasses in each other's picture are each painted once more for the
 * other, and no further (`echoes`). It does not see what changes without any of these, such as a playing video or a
 * canvas of your own: take `live` for those.
 */

import { attachBackdrop } from './backdrop.ts'
import { echoes, listen, redrawBackdrop, redrawn, type BackdropOptions } from './canvas.ts'
import { followCss } from './css-motion.ts'
import { reachOf } from './look-room.ts'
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
  const stop = keepPainted(element, root, canvas, win, options.live)
  return () => {
    stop()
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

/** Whether a change is in what no picture shows: a popup that grows out of its button writes on both, on every frame. */
function isSkipped({ target }: MutationRecord): boolean {
  return target instanceof Element && target.closest('[data-glass-skip]') !== null
}

/** Whether a change is the lens of tabs taking its canvas along (tabs-glass.ts) on a frame it is out. (That it comes out, and is in again, the tab list's own attributes say.) */
const isLens = ({ target, attributeName }: MutationRecord): boolean =>
  attributeName === 'style' && target instanceof HTMLCanvasElement && 'glassLens' in target.dataset

/** Whether a change changes nothing that a glass shows of the page. */
const isNothing = (record: MutationRecord): boolean =>
  isPicture(record) || isBuffer(record) || isLens(record) || isSkipped(record)

type Painter = Awaited<ReturnType<typeof loadPainter>>

type Region = { left: number; top: number; right: number; bottom: number }

/** What a picture for `element` covers, in the viewport: the glass and what its rim reaches, and `spare` px. Null for glass without a size. */
function regionOf(element: HTMLElement, spare = element.offsetHeight): Region | null {
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  // The glass's canvas (its shadow lies below, up to its own height) and what its rim reads past that.
  const margin = reachOf(element.offsetHeight) + spare
  return {
    left: Math.floor(rect.left - margin),
    top: Math.floor(rect.top - margin),
    right: Math.ceil(rect.right + margin),
    bottom: Math.ceil(rect.bottom + margin),
  }
}

/**
 * Whether any of `region` is in the viewport: the larger of the window's and the document's, which differ by the
 * scrollbars and, on a phone, by the browser's bars and a pinch.
 */
function onScreen(region: Region, win: Window): boolean {
  const page = win.document.documentElement
  return (
    region.right > 0 &&
    region.bottom > 0 &&
    region.left < Math.max(win.innerWidth, page.clientWidth) &&
    region.top < Math.max(win.innerHeight, page.clientHeight)
  )
}

/**
 * Whether the picture still holds what lies behind the glass once CSS has moved it: it covers the glass where it is now,
 * and what moved (`movers`) is the glass alone, or something beside `root`, so that what it pictures has not moved.
 */
function holds(canvas: HTMLElement, element: HTMLElement, root: HTMLElement, movers: readonly Element[]): boolean {
  if (movers.some((mover) => mover !== element && (root.contains(mover) || mover.contains(root)))) return false
  const has = canvas.getBoundingClientRect()
  const needs = regionOf(element, 0)
  if (needs === null) return true
  return has.left <= needs.left && has.top <= needs.top && has.right >= needs.right && has.bottom >= needs.bottom
}

/**
 * Paints `root` behind the glass `element` into `canvas`; `changed`: for a change of the page, not only of other glass in
 * the picture. False for glass off screen: what changed waits for the scroll, or whatever else is heard, that brings it
 * back. (A page that scrolls asked for a picture of every such glass on every frame, wherever it was.)
 */
function paintBehind(
  painter: Painter,
  element: HTMLElement,
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  win: Window,
  changed: boolean,
  onStale: () => void,
): boolean {
  const region = regionOf(element)
  const ctx = canvas.getContext('2d')
  if (ctx === null || region === null || !onScreen(region, win)) return false
  if (changed) echoes.delete(canvas)
  else echoes.add(canvas)
  const { left, top } = region
  const width = region.right - left
  const height = region.bottom - top
  const scale = Math.min(2, Math.max(1, win.devicePixelRatio))
  Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const [r, g, b] = surfaceOf(root, win)
  ctx.fillStyle = `rgb(${r * 255} ${g * 255} ${b * 255})`
  ctx.fillRect(0, 0, width, height)
  const skip = (el: Element): boolean => el === element || el.matches('[data-glass-skip]')
  painter.paint(ctx, root, { origin: region, region, skip, onStale })
  redrawBackdrop(canvas)
  return true
}

/** Calls `dirty` for whatever may change what `root` shows behind `element`, `echo` for other glass in it drawn again. Returns what stops. */
function watch(element: HTMLElement, root: HTMLElement, win: Window, dirty: () => void, echo: () => void): () => void {
  const mutations = new MutationObserver((records) => {
    // (What the glass writes on itself is not in the picture.)
    if (records.some((record) => !element.contains(record.target) && !isNothing(record))) dirty()
  })
  mutations.observe(root, { subtree: true, childList: true, attributes: true, characterData: true })
  const resize = new ResizeObserver(dirty)
  resize.observe(root)
  resize.observe(element)
  const hear = (glass: HTMLCanvasElement): void => {
    // (Glass the picture leaves out: a button that grows its popup draws on every frame, and painting the popup's
    // picture again each time kept a large one from ever being sent whole.)
    if (root.contains(glass) && !element.contains(glass) && glass.closest('[data-glass-skip]') === null) echo()
  }
  redrawn.add(hear)
  const passive = { capture: true, passive: true }
  const offs = [
    listen(win, 'scroll', dirty, passive),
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

/** Paints `root` behind `element` into `canvas`, now and whenever it may have changed. Returns what stops. */
function keepPainted(
  element: HTMLElement,
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  win: Window,
  live: boolean,
): () => void {
  let painter: Painter | undefined
  let frame = 0
  let stopped = false
  /** The page changed since the last paint, not only other glass in the picture. */
  let changed = false
  const schedule = (): void => {
    if (frame === 0 && !stopped && painter !== undefined) frame = win.requestAnimationFrame(paint)
  }
  const dirty = (): void => {
    changed = true
    schedule()
  }
  const paint = (): void => {
    win.cancelAnimationFrame(frame)
    frame = 0
    const was = changed
    changed = false
    if (painter === undefined || !paintBehind(painter, element, root, canvas, win, was, dirty)) changed = was
    // (Back on the page it is measured again, which asks for the next one.)
    if (live && element.isConnected) schedule()
  }
  /** CSS moves the glass: painted now, not on the next frame, since the glass is drawn from it on this one. */
  const moved = (movers: readonly Element[]): void => {
    if (holds(canvas, element, root, movers)) return
    changed = true
    paint()
  }
  const offs = [watch(element, root, win, dirty, schedule), followCss(element, win, moved)]
  loadPainter().then(
    (loaded) => {
      painter = loaded
      dirty()
    },
    // (A chunk that does not load leaves the glass on the tier below.)
    () => {},
  )
  return () => {
    stopped = true
    win.cancelAnimationFrame(frame)
    for (const off of offs) off()
  }
}

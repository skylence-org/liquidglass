/**
 * The canvas of one webgl2 glass (backdrop.ts): the renderer it shares with the other glass of its
 * page, where it lies around the glass, and what it shows of the backdrop.
 */

import type { CardGlass } from './card.ts'
import type { FieldGlass } from './field-look.ts'
import { loopOf } from './frames.ts'
import { AROUND_SCALE, aroundSize, reachOf, roomFor, type LookInput, type Room } from './look.ts'
import { onPage, textureWindow, type Box, type Size } from './mapping.ts'
import type { StyleCache } from './styles.ts'
import type { Pressable } from './interaction.ts'
import type { OwnMotion } from './own-motion.ts'
import type { Shadow } from './shadow-look.ts'
import { Renderer, type BackdropSource, type Region } from './webgl.ts'

/** What the webgl2 tier of one glass is given (backdrop.ts, attachBackdrop). */
export type BackdropOptions = {
  /** How far the very edge reads into the glass, in CSS px; undefined: the kit's own. */
  refraction: number | undefined
  /** How much of the glass's own colour covers what it shows; undefined: the kit's own. */
  tint: number | undefined
  /** Upload and redraw on every frame, for a canvas that changes. */
  live: boolean
  /** Swell under a hover and a press, and light up under a press (motion.ts). */
  interactive: boolean
  /** A drop shadow tuned smaller or larger than the kit's own; undefined: its own. */
  shadow: Shadow | undefined
  /** With `interactive`: follow a pointer that holds the glass, stretched (pull.ts). */
  pull: boolean
  /** Card glass (card.ts); null: button glass. */
  card: CardGlass | null
  /** Field glass (field-look.ts), with the height it is shaded for; null: not. */
  field: FieldGlass | null
  /** Badge glass (badge-look.ts): a surface that leans to the mouse, with a lens of its own. */
  badge: boolean
  /** Interactive button glass with a droplet beside it (droplet.ts): the host's `data-glass-drop` child, out or in by its `data-glass-droplet`. */
  droplet: boolean
  /** With `interactive`: the glass moves itself (a tab bar), in place of the swell and the pull. */
  own?: OwnMotion | undefined
  /** Told whether the glass shows the backdrop, whenever that changes. */
  onDrawn(drawn: boolean): void
  /** Given the glass that answers the pointer, or null where it does not (interactive glass only). */
  onGlass(glass: Pressable | null): void
}

/**
 * The longest a picture of the surroundings is kept while the glass moves, in ms (the engine's
 * AROUND_WAIT).
 */
const AROUND_WAIT = 2000

/**
 * The picture of a glass's surroundings that its rim reads, kept as Liquid Glass UI's engine keeps
 * it (engine.ts, its `mirrored` pictures): while the glass moves (a swell, a press, a pull, and
 * the frame after), the picture it had is kept where it was taken, for AROUND_WAIT at most, and
 * taken again once the glass is still. The rim reads it where it lies from the canvas now. Live
 * glass (never `moving` here) takes a new one on every frame. Whether the glass moves is its own:
 * the engine asks it of the whole page (engine.ts, `busy`: any glass moving or the cursor light
 * fading), so there a glass scrolled while another is pressed keeps its picture too, and here it
 * takes a new one (a deviation the traces, of one glass each, do not see).
 */
export class Around {
  #held: { region: Region; left: number; top: number; reach: number; at: number } | null = null
  #moved = false
  /** The last frame read a picture kept from before: the next one is due, to take it again. */
  held = false

  /** The region of the backdrop pictured on this frame (`fresh`, or one kept) and, if kept, where it lies (look.around). */
  of(fresh: Region, look: LookInput, moving: boolean): Region {
    const busy = moving || this.#moved
    this.#moved = moving
    const room = roomFor(look)
    const now = performance.now()
    const held = this.#held
    this.held = held !== null && busy && now - held.at < AROUND_WAIT
    if (held === null || !this.held) {
      this.#held = { region: fresh, left: -room.x, top: -room.top, reach: reachOf(look.height), at: now }
      return fresh
    }
    // The canvas's top left corner now, from the glass's (their m.left, m.top), as it was when taken.
    const left = -room.x
    const top = -room.top
    const { width, height } = held.region
    look.around = { x: held.left - left - held.reach, y: held.top - top - held.reach, width, height }
    return held.region
  }
}

/** The renderer of each document, shared by its glasses and given back when the last one goes. */
const shared = new WeakMap<Document, { renderer: Renderer; users: number; timer: number; unbatch: () => void }>()

/** How long a renderer no glass uses is kept, so glass that comes and goes reuses one context. */
const KEEP_MS = 1000

export function acquire(doc: Document, win: Window): Renderer | null {
  const entry = shared.get(doc)
  if (entry !== undefined) {
    win.clearTimeout(entry.timer)
    entry.users++
    return entry.renderer
  }
  const renderer = Renderer.create(doc, win)
  // The glass of a frame is drawn together at its end, by size.
  if (renderer !== null) shared.set(doc, { renderer, users: 1, timer: 0, unbatch: loopOf(win).batch(renderer) })
  return renderer
}

export function release(doc: Document, win: Window): void {
  const entry = shared.get(doc)
  if (entry === undefined) return
  entry.users--
  if (entry.users > 0) return
  entry.timer = win.setTimeout(() => {
    if (entry.users > 0) return
    entry.unbatch()
    entry.renderer.dispose()
    shared.delete(doc)
  }, KEEP_MS)
}

/**
 * The canvas the glass is drawn into, first in the glass. A framework that rewrites the glass's
 * children (React setting a text child) takes it out with them: each draw puts it back first. A
 * glass at rest is only the pixels of its canvas (the glass listens for the canvas's
 * `contextrestored`, to draw it again).
 */
export function glassCanvas(element: HTMLElement): HTMLCanvasElement {
  const canvas = element.ownerDocument.createElement('canvas')
  canvas.dataset['glassCanvas'] = ''
  canvas.setAttribute('aria-hidden', 'true')
  // Here and in `place`, not only in glass.css: in the flow of a page without it (forgotten, or late) the canvas, sized
  // from the glass, would make the glass larger on every frame.
  canvas.style.position = 'absolute'
  element.prepend(canvas)
  return canvas
}

export function listen(
  target: EventTarget,
  type: string,
  handler: (event: Event) => void,
  options?: AddEventListenerOptions,
): () => void {
  target.addEventListener(type, handler, options)
  return () => {
    target.removeEventListener(type, handler, options)
  }
}

/** What hears a glass come to show something new (a picture of the page that has it in it is painted again). */
export const redrawn: Set<(canvas: HTMLCanvasElement) => void> = new Set()

/**
 * The pictures of the page (dom-backdrop.ts) last painted again only because glass in them had been drawn again. Glass
 * drawn from one tells nobody: two pictures of each other would never rest.
 */
export const echoes: WeakSet<BackdropSource> = new WeakSet()

/** The glass drawn from each backdrop: what each does when that backdrop's pixels change (redrawBackdrop). */
const drawnFrom = new WeakMap<BackdropSource, Set<() => void>>()

/**
 * The backdrop's pixels changed (a canvas or an ImageData drawn again in part): every glass drawn
 * from it uploads it again and draws again on its next frame. A canvas that changes on every frame
 * takes `live` instead.
 */
export function redrawBackdrop(source: BackdropSource): void {
  for (const changed of drawnFrom.get(source) ?? []) changed()
}

/**
 * Hears what changes a glass drawn from `source`: a scroll (`moved`), and the backdrop's pixels
 * (`changed`): an image or canvas's `load`, and redrawBackdrop. Returns what stops all three.
 */
export function hearBackdrop(win: Window, source: BackdropSource, moved: () => void, changed: () => void): () => void {
  let glass = drawnFrom.get(source)
  if (glass === undefined) drawnFrom.set(source, (glass = new Set()))
  glass.add(changed)
  const offs = [listen(win, 'scroll', moved, { capture: true, passive: true })]
  if (onPage(source)) offs.push(listen(source, 'load', changed))
  return () => {
    glass.delete(changed)
    for (const off of offs) off()
  }
}

/** Where the canvas lies on screen, for glass whose layout box is at `left`, `top`: with its room around it. */
export function canvasBox(look: LookInput, left: number, top: number): Box {
  const room = roomFor(look)
  return {
    x: left - room.x,
    y: top - room.top,
    width: look.width + 2 * room.x,
    height: look.height + room.top + room.bottom,
  }
}

/** What the canvas at `at` shows of the backdrop (`fits`: where that is), and of its surroundings; null where it shows none. */
export function regionsOf(
  at: Box,
  look: LookInput,
  fits: ReturnType<StyleCache['content']>,
): { back: Region; around: Region } | null {
  const reach = reachOf(look.height)
  const [aw, ah] = aroundSize(look)
  const near = { x: at.x - reach, y: at.y - reach, width: aw / AROUND_SCALE, height: ah / AROUND_SCALE }
  const back = fits === null ? null : region(at, fits.box, fits.content)
  const around = fits === null ? null : region(near, fits.box, fits.content)
  return back === null || around === null ? null : { back, around }
}

function region(at: Box, box: Box, content: Box): Region | null {
  const where = textureWindow(at, box, content)
  return where === null ? null : { ...where, width: at.width, height: at.height }
}

/**
 * Puts the canvas around the glass: room beside and above it, and below for its shadow. A pull
 * stretches the glass's element: the canvas undoes that about the glass's centre, and the glass
 * draws the stretch itself. Returns where its corner lies in the glass.
 */
export function place(
  canvas: HTMLCanvasElement,
  element: HTMLElement,
  room: Room,
  at: Box,
  stretch: readonly [number, number] | undefined,
): { x: number; y: number } {
  const [sx, sy] = stretch ?? [1, 1]
  const centre = `${room.x + (at.width - 2 * room.x) / 2}px ${room.top + (at.height - room.top - room.bottom) / 2}px`
  const undo =
    sx === 1 && sy === 1 ? '' : `;scale:${(1 / sx).toFixed(6)} ${(1 / sy).toFixed(6)};transform-origin:${centre}`
  const corner = { x: -room.x - element.clientLeft, y: -room.top - element.clientTop }
  const style = `position:absolute;left:${corner.x}px;top:${corner.y}px;width:${at.width}px;height:${at.height}px${undo}`
  if (canvas.getAttribute('style') !== style) canvas.setAttribute('style', style)
  return corner
}

export function naturalSize(source: BackdropSource): Size {
  if (source instanceof HTMLImageElement) return { width: source.naturalWidth, height: source.naturalHeight }
  return { width: source.width, height: source.height }
}

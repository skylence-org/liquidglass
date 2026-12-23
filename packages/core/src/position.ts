/**
 * Where a popup lies against what opened it: the side and the alignment asked for, the room it has there, and what it
 * does when it has none (flip to the other side, slide along it). `place` is the arithmetic and knows no DOM; `follow`
 * writes the result on an element and keeps it right while the page scrolls and resizes. It is what the UI SDK's
 * floating UI does for Liquid Glass UI's popups, in the part the popup family uses.
 */

export type Side = 'top' | 'bottom' | 'left' | 'right'
export type Align = 'start' | 'center' | 'end'

/** A box in the viewport, as `getBoundingClientRect()` gives it. */
export type Box = { left: number; top: number; width: number; height: number }

export type PlaceOptions = {
  /** Which side of the anchor the popup lies on (default `bottom`). */
  side?: Side
  /** How it lines up along that side (default `center`). */
  align?: Align
  /** The gap between the anchor and the popup, in px (default 8). Negative: the popup overlaps the anchor. */
  sideOffset?: number
  /** Moves it along the side, in px (default 0). */
  alignOffset?: number
  /** The room kept clear at the edges of the window (default 8). */
  padding?: number
  /** Goes to the other side when it does not fit and there is more room there (default true). */
  flip?: boolean
  /** Once it has gone to the other side it stays there while it fits, also when it gets smaller (default false). */
  keepSide?: boolean
  /** Right to left: `start` and `end` swap along a horizontal side. */
  rtl?: boolean
  /**
   * The popup lies over the anchor instead of beside it. `edge`: its near edge on the anchor's, growing away from it
   * (`side` says which way). `center`: centred on the anchor.
   */
  over?: 'edge' | 'center'
}

export type Placement = {
  /** The popup's top left corner in the viewport. */
  x: number
  y: number
  /** The side it landed on, after any flip. */
  side: Side
  align: Align
  /** The room it has to grow into on its side, or the window's height for a side popup. */
  availableHeight: number
  /** Where the anchor lies against the popup, for a transform origin: px from the popup's top left. */
  origin: { x: number; y: number }
}

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }

type Size = { width: number; height: number }

/** The room between the anchor and the window's edge on `side`, after the gap and the padding. */
function room(anchor: Box, view: Size, side: Side, gap: number, padding: number): number {
  if (side === 'top') return anchor.top - gap - padding
  if (side === 'left') return anchor.left - gap - padding
  if (side === 'bottom') return view.height - (anchor.top + anchor.height) - gap - padding
  return view.width - (anchor.left + anchor.width) - gap - padding
}

/** How much of the popup the room on `side` cannot hold. */
function need(size: Size, side: Side): number {
  return side === 'top' || side === 'bottom' ? size.height : size.width
}

/** Where the popup's near edge is along the cross axis, for `align`. */
function across(anchorStart: number, anchorSize: number, size: number, align: Align, offset: number): number {
  if (align === 'start') return anchorStart + offset
  if (align === 'end') return anchorStart + anchorSize - size - offset
  return anchorStart + (anchorSize - size) / 2 + offset
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(value, high))
}

/** The side a popup lands on: the one asked for, or the opposite when that holds more and the asked-for one is short. */
function chosenSide(
  anchor: Box,
  size: Size,
  view: Size,
  side: Side,
  gap: number,
  padding: number,
  flip: boolean,
): Side {
  if (!flip) return side
  const here = room(anchor, view, side, gap, padding)
  if (here >= need(size, side)) return side
  const there = room(anchor, view, OPPOSITE[side], gap, padding)
  return there > here ? OPPOSITE[side] : side
}

export function place(anchor: Box, size: Size, view: Size, options: PlaceOptions = {}): Placement {
  const { align = 'center', sideOffset = 8, alignOffset = 0, padding = 8, flip = true, rtl = false, over } = options
  const asked = options.side ?? 'bottom'
  const gap = over === undefined ? sideOffset : -(asked === 'top' || asked === 'bottom' ? anchor.height : anchor.width)
  const side = chosenSide(anchor, size, view, asked, gap, padding, flip)
  const vertical = side === 'top' || side === 'bottom'
  // Along a horizontal side, "start" is the leading edge of the text: the right one when it runs right to left.
  const alignment: Align = !vertical || !rtl || align === 'center' ? align : align === 'start' ? 'end' : 'start'
  const crossAlign: Align = over === 'center' ? 'center' : alignment
  let x: number
  let y: number
  if (vertical) {
    x = across(anchor.left, anchor.width, size.width, crossAlign, alignOffset)
    y = side === 'bottom' ? anchor.top + anchor.height + gap : anchor.top - gap - size.height
    if (over === 'center') y = anchor.top + (anchor.height - size.height) / 2
  } else {
    y = across(anchor.top, anchor.height, size.height, crossAlign, alignOffset)
    x = side === 'right' ? anchor.left + anchor.width + gap : anchor.left - gap - size.width
    if (over === 'center') x = anchor.left + (anchor.width - size.width) / 2
  }
  // Slid along the edge it lies on until it is inside the window (not past the anchor's own reach).
  x = clamp(x, padding, Math.max(padding, view.width - size.width - padding))
  y = clamp(y, padding, Math.max(padding, view.height - size.height - padding))
  const origin = { x: anchor.left + anchor.width / 2 - x, y: anchor.top + anchor.height / 2 - y }
  if (over === undefined) {
    if (vertical) origin.y = side === 'bottom' ? -gap : size.height + gap
    else origin.x = side === 'right' ? -gap : size.width + gap
  }
  const availableHeight = vertical ? room(anchor, view, side, gap, padding) : view.height - 2 * padding
  return { x, y, side, align: alignment, availableHeight: Math.max(0, availableHeight), origin }
}

/** What the glass has on a host that swells or is pulled: how far it scales it, and how far it moves it (px). */
export type Swell = {
  scale: { x: number; y: number }
  translate: { x: number; y: number }
}

/** The swell each glass has on its host now. What the page itself scales or moves is the page's layout, and not in here. */
const swells = new WeakMap<Element, Swell>()

/** The glass on `host` swells it by this much from now on (null: it lies as laid out). */
export function noteSwell(host: Element, swell: Swell | null): void {
  if (swell === null) swells.delete(host)
  else swells.set(host, swell)
}

/**
 * The box a swollen (scaled, pulled) element has in its layout: `box` is what `getBoundingClientRect()` gave, with the
 * scale and the translate in it. A popup lies against that one, so it does not move with a hover that swells its
 * trigger by a pixel or two. `origin` is where the scale turns from, in px from the host's top left corner. `zoom`: how
 * far something round the host scales it. `host`: the box of the swollen element, when `box` is one inside it.
 */
export function unswollen(
  box: Box,
  { scale, translate, origin }: Swell & { origin: { x: number; y: number } },
  zoom = 1,
  host: Box = box,
): Box {
  /** Where a point on screen is with the scale (about `turn`, which the scale leaves in place) and the move taken off. */
  const back = (at: number, turn: number, by: number, moved: number): number => turn - zoom * moved + (at - turn) / by
  return {
    left: back(box.left, host.left + zoom * origin.x * scale.x, scale.x, translate.x),
    top: back(box.top, host.top + zoom * origin.y * scale.y, scale.y, translate.y),
    width: box.width / scale.x,
    height: box.height / scale.y,
  }
}

const boxOf = (element: Element): Box => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { left, top, width, height }
}

/**
 * The box `anchor` has in its layout, without what the glass puts on it, or on a host round it (an item of a button
 * group), for a hover or a press.
 */
export function restBox(anchor: Element): Box {
  const box = boxOf(anchor)
  let host: Element | null = anchor
  while (host !== null && !swells.has(host)) host = host.parentElement
  const swell = host === null ? undefined : swells.get(host)
  if (swell === undefined || !(host instanceof HTMLElement)) return box
  const around = boxOf(host)
  const [x, y] = getComputedStyle(host)
    .transformOrigin.split(' ')
    .map((word) => Number(word.replace('px', '')))
  // (offsetWidth is whole px: a difference under one is its rounding, and no ancestor's scale.)
  const wide = around.width / swell.scale.x
  const zoom = Math.abs(wide - host.offsetWidth) < 1 ? 1 : wide / host.offsetWidth
  return unswollen(box, { ...swell, origin: { x: x ?? 0, y: y ?? 0 } }, zoom, around)
}

export type Follow = {
  /** Places it again now (the content changed size). */
  update(): void
  /** Stops following. */
  destroy(): void
}

/** Writes where `popup` lies, and what the CSS needs of it (see `follow`). */
function put(popup: HTMLElement, spot: Placement, anchor: Box): void {
  const { style } = popup
  style.position = 'fixed'
  style.inset = 'auto'
  style.margin = '0'
  style.left = `${spot.x}px`
  style.top = `${spot.y}px`
  style.setProperty('--glass-anchor-width', `${anchor.width}px`)
  style.setProperty('--glass-anchor-height', `${anchor.height}px`)
  style.setProperty('--glass-available-height', `${spot.availableHeight}px`)
  style.setProperty('--glass-origin', `${spot.origin.x}px ${spot.origin.y}px`)
  popup.dataset['side'] = spot.side
  popup.dataset['align'] = spot.align
}

/**
 * Keeps `popup` (fixed, in the top layer) where `place` puts it against `anchor`, and writes what the CSS needs on it:
 * `data-side`, `data-align`, `--glass-anchor-width`, `--glass-anchor-height`, `--glass-available-height` and
 * `--glass-origin` (where the anchor is in the popup: the transform origin of a popup that grows out of it). It follows
 * the page's scroll and resize and the size of both boxes.
 */
export function follow(anchor: Element, popup: HTMLElement, options: PlaceOptions): Follow {
  const win = popup.ownerDocument.defaultView
  if (win === null) return { update() {}, destroy() {} }
  let frame = 0
  let landed: Side | undefined
  const lay = (): void => {
    const box = restBox(anchor)
    const size = { width: popup.offsetWidth, height: popup.offsetHeight }
    const view = { width: popup.ownerDocument.documentElement.clientWidth, height: win.innerHeight }
    const rtl = win.getComputedStyle(popup).direction === 'rtl'
    const side = options.keepSide === true && landed !== undefined ? { side: landed } : {}
    const spot = place(box, size, view, { ...options, ...side, rtl })
    landed = spot.side
    put(popup, spot, box)
  }
  const apply = (): void => {
    frame = 0
    const { offsetHeight } = popup
    lay()
    // The room it was told it has can make it another height (a list that scrolls inside): it lies for that one.
    if (popup.offsetHeight !== offsetHeight) lay()
  }
  const update = (): void => {
    if (frame === 0) frame = win.requestAnimationFrame(apply)
  }
  apply()
  const observer = new win.ResizeObserver(update)
  observer.observe(popup)
  observer.observe(anchor)
  win.addEventListener('resize', update)
  // Anything that scrolls moves the anchor: the capture phase hears every scroller, not only the window.
  win.addEventListener('scroll', update, { capture: true, passive: true })
  return {
    update: apply,
    destroy() {
      if (frame !== 0) win.cancelAnimationFrame(frame)
      frame = 0
      observer.disconnect()
      win.removeEventListener('resize', update)
      win.removeEventListener('scroll', update, { capture: true })
    },
  }
}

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

/** What the glass writes on a host that swells or is pulled: the CSS `scale` and `translate`, and where they turn from. */
export type Swell = {
  scale: { x: number; y: number }
  translate: { x: number; y: number }
  /** The transform origin, in px from the box's top left corner. */
  origin: { x: number; y: number }
}

/**
 * The box a swollen (scaled, pulled) element has in its layout: `box` is what `getBoundingClientRect()` gave, with the
 * scale and the translate in it. A popup lies against that one, so it does not move with a hover that swells its
 * trigger by a pixel or two (the original holds the trigger still while its popup is open).
 */
export function unswollen(box: Box, { scale, translate, origin }: Swell): Box {
  const sx = scale.x === 0 ? 1 : scale.x
  const sy = scale.y === 0 ? 1 : scale.y
  return {
    left: box.left - translate.x - origin.x * (1 - sx),
    top: box.top - translate.y - origin.y * (1 - sy),
    width: box.width / sx,
    height: box.height / sy,
  }
}

const number = (word: string | undefined, fallback: number): number => {
  const value = Number(word === undefined ? Number.NaN : word.replace('px', ''))
  return Number.isFinite(value) ? value : fallback
}

/** The box `anchor` has in its layout, without the scale and the translate the glass puts on it for a hover or a press. */
export function restBox(anchor: Element): Box {
  const rect = anchor.getBoundingClientRect()
  const box = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  const style = anchor.ownerDocument.defaultView?.getComputedStyle(anchor)
  if (style === undefined) return box
  const scale = style.scale.split(' ')
  const translate = style.translate.split(' ')
  const origin = style.transformOrigin.split(' ')
  const sx = number(scale[0], 1)
  return unswollen(box, {
    scale: { x: sx, y: number(scale[1], sx) },
    translate: { x: number(translate[0], 0), y: number(translate[1], 0) },
    origin: { x: number(origin[0], 0), y: number(origin[1], 0) },
  })
}

export type Follow = {
  /** Places it again now (the content changed size). */
  update(): void
  /** Stops following. */
  destroy(): void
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
  const apply = (): void => {
    frame = 0
    const box = restBox(anchor)
    const size = { width: popup.offsetWidth, height: popup.offsetHeight }
    const view = { width: popup.ownerDocument.documentElement.clientWidth, height: win.innerHeight }
    const rtl = win.getComputedStyle(popup).direction === 'rtl'
    const spot = place(box, size, view, { ...options, rtl })
    const { style } = popup
    style.position = 'fixed'
    style.inset = 'auto'
    style.margin = '0'
    style.left = `${spot.x}px`
    style.top = `${spot.y}px`
    style.setProperty('--glass-anchor-width', `${box.width}px`)
    style.setProperty('--glass-anchor-height', `${box.height}px`)
    style.setProperty('--glass-available-height', `${spot.availableHeight}px`)
    style.setProperty('--glass-origin', `${spot.origin.x}px ${spot.origin.y}px`)
    popup.dataset['side'] = spot.side
    popup.dataset['align'] = spot.align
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

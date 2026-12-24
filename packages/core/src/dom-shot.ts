/**
 * What a picture of the DOM behind a glass (dom-backdrop.ts) held when it was painted, and so what a scroll makes of it.
 * A page that scrolls moves as one piece: its picture is moved along with it, and is still right for as long as the
 * glass reads inside it. That is not so where something in it stays on screen while the page goes by (fixed and sticky
 * elements), or moves by itself: then it is painted again. The terms are those of Liquid Glass UI's GlassLayer.
 */

import { reachOf } from './look-room.ts'

export type Region = { left: number; top: number; right: number; bottom: number }

/** How far something has moved, in CSS px. */
export type Way = { x: number; y: number }
export const STILL: Way = { x: 0, y: 0 }

/** What the painter fills in as it walks the page (`found` in page-picture/dom-snapshot.ts). */
export type Found = { pinned: Element[]; touched: boolean; loose: boolean }

/** How far ahead the picture of a page that scrolls under its glass reaches, in CSS px. */
const AHEAD = 512

/** What a picture for `element` covers, in the viewport: the glass and what its rim reaches, and `spare` px. Null for glass without a size. */
export function regionOf(element: HTMLElement, spare: number = element.offsetHeight): Region | null {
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
export function onScreen(region: Region, win: Window): boolean {
  const page = win.document.documentElement
  return (
    region.right > 0 &&
    region.bottom > 0 &&
    region.left < Math.max(win.innerWidth, page.clientWidth) &&
    region.top < Math.max(win.innerHeight, page.clientHeight)
  )
}

export const within = (inner: Region, outer: Region): boolean =>
  outer.left <= inner.left && outer.top <= inner.top && outer.right >= inner.right && outer.bottom >= inner.bottom

const touch = (a: Region, b: Region): boolean =>
  a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom

const further = (by: number): number => (Math.abs(by) < 1 ? 0 : Math.sign(by) * AHEAD)

/** `region` reaching `AHEAD` px further the way the glass goes over the page: by `x`, `y` px since its last picture. */
export function ahead(region: Region, { x, y }: Way): Region {
  return {
    left: region.left + Math.min(0, further(x)),
    top: region.top + Math.min(0, further(y)),
    right: region.right + Math.max(0, further(x)),
    bottom: region.bottom + Math.max(0, further(y)),
  }
}

/** A picture as it was painted. */
export class Shot {
  readonly #root: HTMLElement
  readonly #at: DOMRect
  readonly #glass: DOMRect
  readonly #pinned: Element[]
  /** Where those that were painted stood. */
  readonly #pins: DOMRect[]
  readonly #loose: boolean

  /** `near`: where pinned elements were painted. */
  constructor(root: HTMLElement, element: HTMLElement, near: Region, found: Found) {
    this.#root = root
    this.#at = root.getBoundingClientRect()
    this.#glass = element.getBoundingClientRect()
    this.#pinned = found.pinned
    this.#pins = found.pinned.map((pin) => pin.getBoundingClientRect()).filter((box) => touch(box, near))
    this.#loose = found.loose
  }

  /**
   * Moves the picture (`canvas`) as far as the page has moved on screen since. Null where the glass `element` can go on
   * reading it; else how far the glass has gone over the page, for the picture to be painted now (`ahead`; nowhere where
   * that one would serve for this frame alone too).
   */
  follow(canvas: HTMLElement, element: HTMLElement): Way | null {
    const needs = regionOf(element, 0)
    if (needs === null) return null
    const root = this.#root.getBoundingClientRect()
    const by = { x: root.left - this.#at.left, y: root.top - this.#at.top }
    if (!this.#serves(needs, by)) return STILL
    canvas.style.translate = `${by.x}px ${by.y}px`
    if (within(needs, canvas.getBoundingClientRect())) return null
    const { left, top } = element.getBoundingClientRect()
    return { x: left - this.#glass.left - by.x, y: top - this.#glass.top - by.y }
  }

  /** Whether the picture, moved by `by`, shows the page in `region` (what the glass reads now) as it is on screen. */
  #serves(region: Region, by: Way): boolean {
    if (by.x === 0 && by.y === 0) return true
    if (this.#loose) return false
    const there = {
      left: region.left - by.x,
      top: region.top - by.y,
      right: region.right - by.x,
      bottom: region.bottom - by.y,
    }
    return (
      !this.#pins.some((pin) => touch(pin, there)) &&
      !this.#pinned.some((pin) => touch(pin.getBoundingClientRect(), region))
    )
  }
}

import { parseRadius } from './displacement.ts'
import type { Rgb } from './look.ts'
import { contentRect, type Box, type Size } from './mapping.ts'
import type { BackdropSource } from './webgl.ts'

/**
 * What a glass reads of computed styles to draw a frame: its corner, the colour it sits on, and how
 * its backdrop fits its box. Read once and kept, so a frame of a glass that moves reads layout
 * (where things are) and no styles; read again when the observers say something changed.
 */
export class StyleCache {
  readonly #element: HTMLElement
  readonly #source: BackdropSource
  readonly #view: Window
  #radius: string | null = null
  #surface: Rgb | null = null
  #fit: { fit: string; position: string; insets: [number, number, number, number] } | null = null

  constructor(element: HTMLElement, source: BackdropSource, view: Window) {
    this.#element = element
    this.#source = source
    this.#view = view
  }

  /** The glass's own class or style changed: its corner, and the colour it sits on, are read again. */
  glassChanged(): void {
    this.#radius = null
    this.#surface = null
  }

  /** The page's theme (or anything around the glass) changed: the colour it sits on is read again. */
  pageChanged(): void {
    this.#surface = null
  }

  /** The backdrop's class or style changed: how it fits its box is read again. */
  sourceChanged(): void {
    this.#fit = null
  }

  /** The corner radius of glass this size, in px. */
  radius(width: number, height: number): number {
    this.#radius ??= this.#view.getComputedStyle(this.#element).borderTopLeftRadius
    return parseRadius(this.#radius, width, height)
  }

  /** The colour the glass sits on: the first ancestor with a painted background, else the page's. */
  surface(): Rgb {
    this.#surface ??= surfaceOf(this.#element.parentElement, this.#view)
    return this.#surface
  }

  /**
   * Where the backdrop is on the page: its content box (its border box less borders and padding),
   * and the rectangle its content is drawn in, given its natural size (which the box crops).
   */
  content(natural: Size): { box: Box; content: Box } {
    if (this.#fit === null) {
      const s = this.#view.getComputedStyle(this.#source)
      const insets: [number, number, number, number] = [
        px(s.borderLeftWidth) + px(s.paddingLeft),
        px(s.borderTopWidth) + px(s.paddingTop),
        px(s.borderRightWidth) + px(s.paddingRight),
        px(s.borderBottomWidth) + px(s.paddingBottom),
      ]
      this.#fit = { fit: s.objectFit, position: s.objectPosition, insets }
    }
    const [left, top, right, bottom] = this.#fit.insets
    const rect = this.#source.getBoundingClientRect()
    const box = {
      x: rect.x + left,
      y: rect.y + top,
      width: rect.width - left - right,
      height: rect.height - top - bottom,
    }
    return { box, content: contentRect(box, natural, this.#fit.fit, this.#fit.position) }
  }
}

function surfaceOf(from: Element | null, view: Window): Rgb {
  for (let at = from; at !== null; at = at.parentElement) {
    const colour = resolve(view.getComputedStyle(at).backgroundColor, view.document)
    if (colour !== null) return colour
  }
  return view.getComputedStyle(view.document.documentElement).colorScheme.includes('dark') ? [0, 0, 0] : [1, 1, 1]
}

/**
 * Hears the glass and the backdrop change size or style (and tells the style cache what to read
 * again: a size can cross a breakpoint), and the backdrop's source change. `quiet` drops what was
 * heard since it last told: a style the glass writes on itself.
 */
export function observe(
  element: HTMLElement,
  source: BackdropSource,
  styles: StyleCache,
  moved: () => void,
  changed: () => void,
): { stop: () => void; quiet: () => void } {
  const resize = new ResizeObserver(() => {
    styles.glassChanged()
    styles.sourceChanged()
    moved()
  })
  const restyle = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type !== 'attributes') continue
      if (record.target === source) styles.sourceChanged()
      else styles.glassChanged()
    }
    moved()
  })
  const replaced = new MutationObserver(changed)
  resize.observe(element)
  resize.observe(source)
  restyle.observe(element, { attributes: true, attributeFilter: ['class', 'style'], childList: true })
  restyle.observe(source, { attributes: true, attributeFilter: ['class', 'style'] })
  replaced.observe(source, { attributes: true, attributeFilter: ['src', 'srcset', 'width', 'height'] })
  return {
    stop: () => {
      resize.disconnect()
      restyle.disconnect()
      replaced.disconnect()
    },
    quiet: () => {
      restyle.takeRecords()
    },
  }
}

/** Hears the page's theme change: a class, a style or `data-theme` on the root or the body, or the system's colour scheme. */
export function watchTheme(doc: Document, win: Window, changed: () => void): () => void {
  const observer = new MutationObserver(changed)
  for (const at of [doc.documentElement, doc.body]) {
    observer.observe(at, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
  }
  const scheme = win.matchMedia('(prefers-color-scheme: dark)')
  scheme.addEventListener('change', changed)
  return () => {
    observer.disconnect()
    scheme.removeEventListener('change', changed)
  }
}

/** Computed colours already resolved, and the 1 × 1 canvas each document resolves them on. */
const resolved = new Map<string, Rgb | null>()
const probes = new WeakMap<Document, CanvasRenderingContext2D | null>()

/**
 * A computed colour as sRGB 0 to 1, or null where it is not painted (transparent). Any CSS colour
 * (oklch, color(), lab…) is painted into a 1 × 1 canvas and read back, as Liquid Glass UI does.
 */
function resolve(value: string, doc: Document): Rgb | null {
  const known = resolved.get(value)
  if (known !== undefined) return known
  let probe = probes.get(doc)
  if (probe === undefined) {
    const canvas = doc.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    probe = canvas.getContext('2d', { willReadFrequently: true })
    probes.set(doc, probe)
  }
  if (probe === null) return [1, 1, 1]
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = value
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data
  const colour: Rgb | null = a === 0 ? null : [r / 255, g / 255, b / 255]
  if (resolved.size > 400) resolved.clear()
  resolved.set(value, colour)
  return colour
}

function px(value: string): number {
  return Number(value.replace(/px$/u, '')) || 0
}

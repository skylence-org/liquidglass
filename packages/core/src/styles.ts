import { cornersOf } from './displacement.ts'
import type { Rgb } from './look.ts'
import { contentRect, onPage, type Box, type Size } from './mapping.ts'
import type { BackdropSource } from './webgl.ts'

/** Tinted glass's own colours as its CSS has them: its fill and its border line (0 to 1, with alpha). */
export type Paint = {
  fill: Rgba
  /** The top border's width, where it is solid (0 otherwise), and its colour. */
  borderWidth: number
  border: Rgba
  /** It has a background image, or a border that is neither solid nor none: tinted glass cannot paint it. */
  cannot: boolean
}

export type Rgba = readonly [number, number, number, number]

/**
 * What a glass reads of computed styles to draw a frame: its corner, the colour it sits on, and how
 * its backdrop fits its box (or, for tinted glass, its own fill). Read once and kept, so a frame of
 * a glass that moves reads layout (where things are) and no styles; read again when the observers
 * say something changed.
 */
export class StyleCache {
  readonly #element: HTMLElement
  readonly #source: BackdropSource | null
  readonly #view: Window
  #corners: Pick<
    CSSStyleDeclaration,
    'borderTopLeftRadius' | 'borderTopRightRadius' | 'borderBottomRightRadius' | 'borderBottomLeftRadius'
  > | null = null
  #surface: Rgb | null = null
  #paint: Paint | null = null
  #fit: { fit: string; position: string; insets: [number, number, number, number] } | null = null

  constructor(element: HTMLElement, source: BackdropSource | null, view: Window) {
    this.#element = element
    this.#source = source
    this.#view = view
  }

  /** The glass's own class or style changed: its corner, its fill and the colour it sits on are read again. */
  glassChanged(): void {
    this.#corners = null
    this.#surface = null
    this.#paint = null
  }

  /** The glass's own colours may have changed (a hover that has a colour of its own): they are read again. */
  repainted(): void {
    this.#paint = null
  }

  /** The page's theme (or anything around the glass) changed: its fill and border and the colour it sits on are read again. */
  pageChanged(): void {
    this.#surface = null
    this.#paint = null
  }

  /** The backdrop's class or style changed: how it fits its box is read again. */
  sourceChanged(): void {
    this.#fit = null
  }

  /** Whether the glass's fill is read and kept (`paint` reads nothing then). */
  get painted(): boolean {
    return this.#paint !== null
  }

  /**
   * Tinted glass's fill and border line, as Liquid Glass UI reads them: with the drawn glass
   * briefly lifted (its tier taken off, transitions held), since a drawn tinted glass hides the
   * element's own fill. The same object until it is read again. The lift writes the element's
   * style: whoever observes it should not hear that.
   */
  paint(): Paint {
    if (this.#paint !== null) return this.#paint
    const element = this.#element
    const doc = this.#view.document
    const tier = element.dataset['glassTier']
    const lifted = tier === 'webgl2'
    const transition = element.style.getPropertyValue('transition')
    const priority = element.style.getPropertyPriority('transition')
    if (lifted) {
      // (Important: a page may put its own on everything while its theme turns.)
      element.style.setProperty('transition', 'none', 'important')
      delete element.dataset['glassTier']
    }
    const s = this.#view.getComputedStyle(element)
    const solid = s.borderTopStyle === 'solid'
    const paint = {
      fill: resolveRgba(s.backgroundColor, doc),
      borderWidth: solid ? px(s.borderTopWidth) : 0,
      border: resolveRgba(s.borderTopColor, doc),
      cannot: s.backgroundImage !== 'none' || (!solid && s.borderTopStyle !== 'none'),
    }
    if (lifted) {
      element.dataset['glassTier'] = tier
      // Styles settle with the tier back on before transitions may run again.
      void this.#view.getComputedStyle(element).getPropertyValue('background-color')
      element.style.setProperty('transition', transition, priority)
    }
    this.#paint = paint
    return paint
  }

  /** The corner radius of glass this size, in px, and its four corners where they differ (see `cornersOf`). */
  shape(width: number, height: number): ReturnType<typeof cornersOf> {
    if (this.#corners === null) {
      const style = this.#view.getComputedStyle(this.#element)
      this.#corners = {
        borderTopLeftRadius: style.borderTopLeftRadius,
        borderTopRightRadius: style.borderTopRightRadius,
        borderBottomRightRadius: style.borderBottomRightRadius,
        borderBottomLeftRadius: style.borderBottomLeftRadius,
      }
    }
    return cornersOf(this.#corners, width, height)
  }

  /** The colour the glass sits on: the first ancestor with a painted background, else the page's. */
  surface(): Rgb {
    this.#surface ??= surfaceOf(this.#element.parentElement, this.#view)
    return this.#surface
  }

  /**
   * Where the backdrop is on the page: its content box (its border box less borders and padding),
   * and the rectangle its content is drawn in, given its natural size (which the box crops). An
   * ImageData is a picture of the viewport: its box is the viewport, filled.
   */
  content(natural: Size): { box: Box; content: Box } | null {
    if (this.#source === null) return null
    if (!onPage(this.#source)) {
      const box = { x: 0, y: 0, width: this.#view.innerWidth, height: this.#view.innerHeight }
      return { box, content: box }
    }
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

export function surfaceOf(from: Element | null, view: Window): Rgb {
  for (let at = from; at !== null; at = at.parentElement) {
    const colour = resolve(view.getComputedStyle(at).backgroundColor, view.document)
    if (colour !== null) return colour
  }
  return view.getComputedStyle(view.document.documentElement).colorScheme.includes('dark') ? [0, 0, 0] : [1, 1, 1]
}

/**
 * Hears the glass and the backdrop change size or style (and tells the style cache what to read
 * again: a size can cross a breakpoint), and the backdrop's source change. `children` hears the glass's
 * own children come and go. `quiet` drops the styles written since it last told: the glass writes its own.
 */
export function observe(
  element: HTMLElement,
  source: BackdropSource | null,
  styles: StyleCache,
  moved: () => void,
  changed: () => void,
  children: () => void,
): { stop: () => void; quiet: () => void } {
  const resize = new ResizeObserver(() => {
    styles.glassChanged()
    styles.sourceChanged()
    moved()
  })
  const hear = (records: MutationRecord[]): void => {
    if (records.length === 0) return
    for (const record of records) {
      if (record.type !== 'attributes') children()
      else if (record.target === source) styles.sourceChanged()
      else styles.glassChanged()
    }
    moved()
  }
  const restyle = new MutationObserver(hear)
  const replaced = new MutationObserver(changed)
  resize.observe(element)
  // (A state that may bring colours of its own, as Liquid Glass UI hears it, is a change of style too.)
  restyle.observe(element, { attributes: true, attributeFilter: GLASS_ATTRIBUTES, childList: true })
  if (source !== null && onPage(source)) {
    resize.observe(source)
    restyle.observe(source, { attributes: true, attributeFilter: ['class', 'style'] })
    replaced.observe(source, { attributes: true, attributeFilter: ['src', 'srcset', 'width', 'height'] })
  }
  return {
    stop: () => {
      resize.disconnect()
      restyle.disconnect()
      replaced.disconnect()
    },
    quiet: () => {
      hear(restyle.takeRecords().filter((r) => r.attributeName !== 'style' || r.target === source))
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

/** A colour, or a custom property that may give one. */
const COLOUR = /color$|^--/u

/**
 * Hears a colour end its transition on the glass or on something around it: what was read of it on the way (a theme
 * that fades in) is not the colour it ends in.
 */
export function watchFades(element: HTMLElement, changed: () => void): () => void {
  const doc = element.ownerDocument
  const ended = ({ target, propertyName }: TransitionEvent): void => {
    if (COLOUR.test(propertyName) && target instanceof Element && target.contains(element)) changed()
  }
  doc.addEventListener('transitionend', ended, { passive: true })
  return () => {
    doc.removeEventListener('transitionend', ended)
  }
}

const GLASS_ATTRIBUTES = [
  'class',
  'style',
  'data-glass-apart',
  'data-glass-droplet',
  'disabled',
  'aria-pressed',
  'aria-checked',
  'aria-selected',
  'aria-expanded',
  'data-state',
]

/** Computed colours already resolved, and the 1 × 1 canvas each document resolves them on. */
const resolved = new Map<string, Rgba>()
const probes = new WeakMap<Document, CanvasRenderingContext2D | null>()

/** A computed colour as sRGB 0 to 1, or null where it is not painted (transparent). */
function resolve(value: string, doc: Document): Rgb | null {
  const [r, g, b, a] = resolveRgba(value, doc)
  return a === 0 ? null : [r, g, b]
}

/**
 * A computed colour as sRGB and alpha, 0 to 1. Any CSS colour (oklch, color(), lab…) is painted
 * into a 1 × 1 canvas and read back, as Liquid Glass UI does.
 */
export function resolveRgba(value: string, doc: Document): Rgba {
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
  if (probe === null) return [1, 1, 1, 1]
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = value
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data
  const colour: Rgba = [r / 255, g / 255, b / 255, a / 255]
  if (resolved.size > 400) resolved.clear()
  resolved.set(value, colour)
  return colour
}

function px(value: string): number {
  return Number(value.replace(/px$/u, '')) || 0
}

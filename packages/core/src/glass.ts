import { displacementPixels, type GlassShape } from './displacement.ts'
import { PLAIN_QUERY, supportsSvgBackdrop, type GlassTier } from './tier.ts'

export type GlassOptions = {
  /** How far the rim reads into the glass, in CSS pixels at the very edge. Default 40. */
  refraction?: number
  /** Width of the refracting band along the rim, in CSS pixels. Default 16. */
  bevel?: number
}

export type Glass = {
  /** The tier drawing this glass right now. It changes when a preference changes. */
  readonly tier: GlassTier
  /** Takes the glass off: listeners, observers and the filter go, and the element is left as it was. Safe to call twice. */
  destroy(): void
}

const SVG = 'http://www.w3.org/2000/svg'

/** Whether a window draws SVG backdrop filters, asked once per window. */
const svgSupport = new WeakMap<Window, boolean>()

let ids = 0

/**
 * Puts glass on an element. The look itself comes from glass.css (the element gets
 * `data-glass`); this adds what CSS cannot do alone: refraction at the rim where the browser
 * draws SVG backdrop filters, kept in step with the element's size and corner radius and dropped
 * while the user asks for reduced transparency, more contrast or forced colours.
 */
export function createGlass(element: HTMLElement, options: GlassOptions = {}): Glass {
  const { refraction = 40, bevel = 16 } = options
  const win = element.ownerDocument.defaultView
  const restore = remember(element)
  const capable = drawsSvgBackdrop(win)
  const plain = win?.matchMedia(PLAIN_QUERY)
  let tier: GlassTier = 'css'
  let rim: RimFilter | null = null
  let destroyed = false

  const draw = (): void => {
    rim?.draw(shapeOf(element), bevel)
  }
  const drop = (): void => {
    rim?.remove()
    rim = null
    element.style.removeProperty('--glass-refraction')
  }
  const update = (): void => {
    if (destroyed) return
    tier = capable && plain?.matches !== true ? 'svg' : 'css'
    if (tier === 'svg' && rim === null) {
      rim = new RimFilter(element.ownerDocument, refraction)
      draw()
      element.style.setProperty('--glass-refraction', `url(#${rim.id})`)
    }
    if (tier === 'css') drop()
    element.dataset['glassTier'] = tier
  }

  const unwatch = watchShape(element, draw)
  plain?.addEventListener('change', update)
  update()

  return {
    get tier() {
      return tier
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      plain?.removeEventListener('change', update)
      unwatch()
      drop()
      restore()
    },
  }
}

/** Calls `draw` when the element's size changes, or a class or style that may change its radius. */
function watchShape(element: HTMLElement, draw: () => void): () => void {
  const resize = new ResizeObserver(draw)
  const restyle = new MutationObserver(draw)
  resize.observe(element)
  restyle.observe(element, { attributes: true, attributeFilter: ['class', 'style'] })
  return () => {
    resize.disconnect()
    restyle.disconnect()
  }
}

/** Marks the element as glass and returns what puts it back exactly as it was. */
function remember(element: HTMLElement): () => void {
  const hadGlass = Object.hasOwn(element.dataset, 'glass')
  const hadStyle = element.hasAttribute('style')
  if (!hadGlass) element.dataset['glass'] = ''
  return () => {
    delete element.dataset['glassTier']
    if (!hadGlass) delete element.dataset['glass']
    if (!hadStyle && element.getAttribute('style') === '') element.removeAttribute('style')
  }
}

function drawsSvgBackdrop(win: Window | null): boolean {
  if (win === null) return false
  let known = svgSupport.get(win)
  if (known === undefined) {
    known = supportsSvgBackdrop(win)
    svgSupport.set(win, known)
  }
  return known
}

/** The element's shape as the displacement map needs it. */
function shapeOf(element: HTMLElement): GlassShape {
  const box = element.getBoundingClientRect()
  const radius = element.ownerDocument.defaultView?.getComputedStyle(element).borderTopLeftRadius ?? '0'
  return { width: box.width, height: box.height, radius: Number(/^[\d.]+/u.exec(radius)?.[0] ?? 0) }
}

/** One glass's own SVG filter: its displacement map, then the displacement itself. */
class RimFilter {
  readonly id = `liquidglass-${++ids}`
  readonly #doc: Document
  readonly #filter: SVGFilterElement
  readonly #image: SVGFEImageElement
  #drawn = ''

  constructor(doc: Document, refraction: number) {
    this.#doc = doc
    this.#filter = svgElement(doc, 'filter', {
      id: this.id,
      x: '0',
      y: '0',
      filterUnits: 'userSpaceOnUse',
      'color-interpolation-filters': 'sRGB',
    })
    this.#image = svgElement(doc, 'feImage', { x: '0', y: '0', preserveAspectRatio: 'none', result: 'map' })
    const displace = svgElement(doc, 'feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'map',
      scale: String(refraction * 2),
      xChannelSelector: 'R',
      yChannelSelector: 'G',
    })
    this.#filter.append(this.#image, displace)
    filterContainer(doc).append(this.#filter)
  }

  /** Draws the map for this shape, unless it is the shape already drawn. */
  draw(shape: GlassShape, bevel: number): void {
    const width = Math.max(1, Math.round(shape.width))
    const height = Math.max(1, Math.round(shape.height))
    const key = `${width} ${height} ${shape.radius} ${bevel}`
    if (key === this.#drawn) return
    const canvas = this.#doc.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx === null) return
    const data = ctx.createImageData(width, height)
    data.data.set(displacementPixels(shape, bevel))
    ctx.putImageData(data, 0, 0)
    this.#drawn = key
    setAttributes(this.#image, { href: canvas.toDataURL(), width: String(width), height: String(height) })
    setAttributes(this.#filter, { width: String(width), height: String(height) })
  }

  remove(): void {
    const container = this.#filter.parentElement
    this.#filter.remove()
    if (container !== null && container.childElementCount === 0) container.remove()
  }
}

/** The hidden SVG holding every glass filter of a document, made when the first one is needed. */
function filterContainer(doc: Document): SVGSVGElement {
  const existing = doc.querySelector<SVGSVGElement>('svg[data-glass-filters]')
  if (existing !== null) return existing
  const svg = svgElement(doc, 'svg', { 'aria-hidden': 'true', width: '0', height: '0' })
  svg.dataset['glassFilters'] = ''
  svg.style.position = 'absolute'
  svg.style.overflow = 'hidden'
  doc.body.append(svg)
  return svg
}

function svgElement<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attributes: Record<string, string>,
): SVGElementTagNameMap[K] {
  const element = doc.createElementNS(SVG, tag)
  setAttributes(element, attributes)
  return element
}

function setAttributes(element: Element, attributes: Record<string, string>): void {
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
}

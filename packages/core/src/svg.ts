import { cornersOf, displacementPixels, type GlassShape } from './displacement.ts'
import { supportsSvgBackdrop } from './tier.ts'

/** The svg tier: a filter per glass, in one hidden SVG of the document. */

const SVG = 'http://www.w3.org/2000/svg'

/** Whether a window draws SVG backdrop filters, asked once per window. */
const svgSupport = new WeakMap<Window, boolean>()

let ids = 0

export function drawsSvgBackdrop(win: Window | null): boolean {
  if (win === null) return false
  let known = svgSupport.get(win)
  if (known === undefined) {
    known = supportsSvgBackdrop(win)
    svgSupport.set(win, known)
  }
  return known
}

/**
 * The element's shape as the displacement map needs it: its layout size (a transform such as a
 * press's `scale` does not change the filter's space) and its corners.
 */
export function shapeOf(element: HTMLElement): GlassShape {
  const width = element.offsetWidth
  const height = element.offsetHeight
  const style = element.ownerDocument.defaultView?.getComputedStyle(element)
  return { width, height, ...(style === undefined ? { radius: 0 } : cornersOf(style, width, height)) }
}

/** One glass's own SVG filter: its displacement map, then the displacement itself. */
export class RimFilter {
  readonly id: string = `liquidglass-${++ids}`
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
    // Until the map image has decoded, the filter reads a flat neutral grey instead (no
    // displacement), so the first frames never shift the whole backdrop.
    const neutral = svgElement(doc, 'feFlood', { 'flood-color': 'rgb(128 128 128)', result: 'neutral' })
    this.#image = svgElement(doc, 'feImage', { x: '0', y: '0', preserveAspectRatio: 'none', result: 'image' })
    const map = svgElement(doc, 'feMerge', { result: 'map' })
    map.append(svgElement(doc, 'feMergeNode', { in: 'neutral' }), svgElement(doc, 'feMergeNode', { in: 'image' }))
    const displace = svgElement(doc, 'feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'map',
      scale: String(refraction * 2),
      xChannelSelector: 'R',
      yChannelSelector: 'G',
    })
    this.#filter.append(neutral, this.#image, map, displace)
    filterContainer(doc).append(this.#filter)
  }

  /** Draws the map for this shape, unless it is the shape already drawn. */
  draw(shape: GlassShape, bevel: number): void {
    const width = Math.max(1, Math.round(shape.width))
    const height = Math.max(1, Math.round(shape.height))
    const key = `${width} ${height} ${shape.corners?.join(' ') ?? shape.radius} ${bevel}`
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

/*!
 * Ported from Liquid Glass UI's GlassLens (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-lens.tsx, paintOptions and drawSvg). MIT License, Copyright (c) 2026 Bilal Abdullah
 * Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the lens of tabs sees, painted by the tabs themselves (no snapshot of the page): the track,
 * the tabs and their labels into one 2D canvas in the colours a label has beneath the clear lens
 * (`back`), and the labels again in the selected colour into another (`front`), which the glass
 * draws over the lens where it is frosted. The lens reads each label in the selected colour
 * wherever it covers it, and in its own everywhere else.
 */

const images = new WeakMap<Element, Map<string, HTMLImageElement>>()

/** A length in px, 0 where it is not one. */
const px = (value: string): number => Number(value.replace(/px$/u, '')) || 0

/** An icon (an `<svg>`) drawn in `color`; `redraw` is called once its picture has loaded. */
function drawSvg(
  ctx: CanvasRenderingContext2D,
  el: SVGSVGElement,
  color: string,
  at: { x: number; y: number; width: number; height: number },
  redraw: () => void,
): void {
  let byColor = images.get(el)
  if (byColor === undefined) images.set(el, (byColor = new Map<string, HTMLImageElement>()))
  let img = byColor.get(color)
  if (img === undefined) {
    const clone = el.cloneNode(true)
    if (!(clone instanceof SVGSVGElement)) return
    clone.removeAttribute('class')
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(at.width))
    clone.setAttribute('height', String(at.height))
    clone.style.color = color
    img = new Image()
    img.addEventListener('load', redraw)
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
    byColor.set(color, img)
  }
  if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, at.x, at.y, at.width, at.height)
}

const painted = (c: string): boolean =>
  c !== '' && c !== 'transparent' && !/rgba\(.*,\s*0\)$/u.test(c) && !/\/\s*0\)$/u.test(c)

/** What each element asks of the painter: where it is on the canvas (from the tab list's corner), its style, its colours. */
type Paint = {
  back: CanvasRenderingContext2D
  front: CanvasRenderingContext2D
  origin: DOMRect
  /** The selected colour, and the colour a label has beneath the clear lens (the selected one, unless that reads worse on the track than its own). */
  selected: string
  through: (own: string) => string
  redraw: () => void
  lang: string | undefined
}

/** A tab's box and border, in the colours it has beneath the lens. The selected tab's fill is the flat highlight the lens replaces. */
function paintBox(paint: Paint, el: Element, style: CSSStyleDeclaration, r: DOMRect): void {
  const x = r.left - paint.origin.left
  const y = r.top - paint.origin.top
  const { back } = paint
  const radius = Math.min(px(style.borderTopLeftRadius), r.width / 2, r.height / 2)
  if (painted(style.backgroundColor) && el.getAttribute('aria-selected') !== 'true') {
    back.beginPath()
    back.roundRect(x, y, r.width, r.height, radius)
    back.fillStyle = style.backgroundColor
    back.fill()
  }
  const line = px(style.borderTopWidth)
  if (line > 0 && style.borderTopStyle !== 'none' && painted(style.borderTopColor)) {
    back.beginPath()
    back.roundRect(x + line / 2, y + line / 2, r.width - line, r.height - line, Math.max(0, radius - line / 2))
    back.lineWidth = line
    back.strokeStyle = style.borderTopColor
    back.stroke()
  }
}

/** A run of text, as the page shows it (`text-transform`), in both pictures. */
function paintText(paint: Paint, node: Node, style: CSSStyleDeclaration): void {
  const range = node.ownerDocument?.createRange()
  const raw = node.textContent?.trim() ?? ''
  if (range === undefined || raw === '') return
  range.selectNodeContents(node)
  const box = range.getBoundingClientRect()
  if (box.width < 1) return
  const transform = style.textTransform
  const text =
    transform === 'uppercase'
      ? raw.toLocaleUpperCase(paint.lang)
      : transform === 'lowercase'
        ? raw.toLocaleLowerCase(paint.lang)
        : raw
  const pictures: [CanvasRenderingContext2D, string][] = [
    [paint.back, paint.through(style.color)],
    [paint.front, paint.selected],
  ]
  for (const [ctx, color] of pictures) {
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const m = ctx.measureText(text)
    ctx.fillStyle = color
    const top = box.top - paint.origin.top + (box.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2
    ctx.fillText(text, box.left - paint.origin.left, top + m.fontBoundingBoxAscent)
  }
}

function walk(paint: Paint, el: Element): void {
  if (el instanceof HTMLCanvasElement || (el instanceof HTMLElement && 'glassSkip' in el.dataset)) return
  const style = getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') return
  const r = el.getBoundingClientRect()
  if (el instanceof SVGSVGElement) {
    if (r.width < 1 || r.height < 1) return
    const at = { x: r.left - paint.origin.left, y: r.top - paint.origin.top, width: r.width, height: r.height }
    drawSvg(paint.back, el, paint.through(style.color), at, paint.redraw)
    drawSvg(paint.front, el, paint.selected, at, paint.redraw)
    return
  }
  if (style.display !== 'contents' && r.width > 1 && r.height > 1) paintBox(paint, el, style, r)
  for (const node of el.childNodes) {
    if (node instanceof Element) walk(paint, node)
    else if (node.nodeType === Node.TEXT_NODE) paintText(paint, node, style)
  }
}

/**
 * Paints the tab list `root` into `back` (everything beneath the lens, on `surface`, the colour the
 * list sits on) and its labels into `front` in the `selected` colour. `through` is the colour a
 * label has beneath the clear lens.
 */
export function paintTabs(
  back: CanvasRenderingContext2D,
  front: CanvasRenderingContext2D,
  root: HTMLElement,
  colours: { selected: string; through: (own: string) => string; surface: string },
  redraw: () => void,
): void {
  let lang: string | undefined
  try {
    lang = Intl.getCanonicalLocales(root.ownerDocument.documentElement.lang)[0]
  } catch {
    // Not a language tag: the default locale's rules apply.
  }
  const { width, height } = back.canvas
  back.save()
  back.setTransform(1, 0, 0, 1, 0, 0)
  back.fillStyle = colours.surface
  back.fillRect(0, 0, width, height)
  back.restore()
  walk({ back, front, origin: root.getBoundingClientRect(), redraw, lang, ...colours }, root)
}

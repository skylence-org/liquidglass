/**
 * Where a backdrop's pixels are on the page: which part of the image or canvas sits behind
 * a glass. Everything here works in page coordinates (CSS pixels, as getBoundingClientRect gives).
 */

import type { BackdropSource } from './webgl.ts'

export type Box = { x: number; y: number; width: number; height: number }
export type Size = { width: number; height: number }

/** Whether a backdrop is an element on the page (else an ImageData, a picture of the viewport). */
export function onPage(source: BackdropSource): source is HTMLImageElement | HTMLCanvasElement {
  return 'nodeType' in source
}

/**
 * The rectangle a backdrop's content is drawn in, given its content box, its natural size and its
 * computed `object-fit` and `object-position`. It can be larger than the box (`cover`, `none`),
 * in which case the box crops it.
 */
export function contentRect(box: Box, natural: Size, fit: string, position: string): Box {
  if (natural.width <= 0 || natural.height <= 0) return box
  const size = fittedSize(box, natural, fit)
  const [x, y] = parsePosition(position, box.width - size.width, box.height - size.height)
  return { x: box.x + x, y: box.y + y, width: size.width, height: size.height }
}

function fittedSize(box: Size, natural: Size, fit: string): Size {
  const contain = Math.min(box.width / natural.width, box.height / natural.height)
  const cover = Math.max(box.width / natural.width, box.height / natural.height)
  const scale = (s: number): Size => ({ width: natural.width * s, height: natural.height * s })
  if (fit === 'contain') return scale(contain)
  if (fit === 'cover') return scale(cover)
  if (fit === 'none') return natural
  if (fit === 'scale-down') return scale(Math.min(1, contain))
  return { width: box.width, height: box.height }
}

/**
 * A computed `object-position` as an offset from the box's top left corner, given the free space
 * along each axis (negative when the content is larger than the box). Browsers compute two values,
 * each a length, a percentage or a `calc()` of both (`right 10px` computes to
 * `calc(100% - 10px)`); keywords are read too.
 */
export function parsePosition(value: string, freeX: number, freeY: number): [number, number] {
  const [first = '50%', second = '50%'] = splitTopLevel(value.trim())
  return [offset(first, freeX, 'left', 'right'), offset(second, freeY, 'top', 'bottom')]
}

/** Splits on whitespace that is not inside parentheses. */
function splitTopLevel(value: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of value) {
    if (char === '(') depth++
    if (char === ')') depth--
    if (/\s/u.test(char) && depth === 0) {
      if (current !== '') parts.push(current)
      current = ''
    } else current += char
  }
  if (current !== '') parts.push(current)
  return parts
}

function offset(token: string, free: number, start: string, end: string): number {
  if (token === start) return 0
  if (token === end) return free
  if (token === 'center') return free / 2
  const inner = token.startsWith('calc(') && token.endsWith(')') ? token.slice(5, -1) : token
  let total = 0
  let terms = 0
  for (const [, sign, number, unit] of inner.matchAll(/([+-]?)\s*([\d.]+)(%|px)?/gu)) {
    const magnitude = Number(number) * (sign === '-' ? -1 : 1)
    total += unit === '%' ? (free * magnitude) / 100 : magnitude
    terms++
  }
  return terms === 0 ? free / 2 : total
}

/** A rectangle in texture coordinates of the content: 0 to 1 across it. */
export function inTexture(rect: Box, content: Box): Box {
  return {
    x: (rect.x - content.x) / content.width,
    y: (rect.y - content.y) / content.height,
    width: rect.width / content.width,
    height: rect.height / content.height,
  }
}

/**
 * What the glass needs to read the backdrop: `window`, the glass in texture coordinates of the
 * content, and `visible`, the part of the content that is actually on screen (the content cropped
 * by its box, as `cover` and `none` crop it). Glass outside `visible` shows no backdrop. Null
 * while there is nothing to read (a box or a content of no size).
 */
export function textureWindow(glass: Box, box: Box, content: Box): { window: Box; visible: Box } | null {
  if (content.width <= 0 || content.height <= 0 || box.width <= 0 || box.height <= 0) return null
  const left = Math.max(box.x, content.x)
  const top = Math.max(box.y, content.y)
  const right = Math.min(box.x + box.width, content.x + content.width)
  const bottom = Math.min(box.y + box.height, content.y + content.height)
  const visible = { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
  return { window: inTexture(glass, content), visible: inTexture(visible, content) }
}

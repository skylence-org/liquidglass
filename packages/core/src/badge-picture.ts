/*!
 * Ported from Liquid Glass UI's GlassBadge (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-badge.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * The picture a badge's glass draws from (badge.ts): a canvas the badge paints itself, laid out
 * where the glass's own canvas is. Their badge's paint (glass-badge.tsx): the colour it sits on,
 * its own colour over it by `tint`, then its text (a flowing row of "text ▪ text ▪", or centred and
 * still), all in CSS px with the badge's top left corner at the origin.
 */

import { badgeRoomOf } from './badge-look.ts'
import { badgeText, variantOf, type GlassBadgeOptions } from './badge-options.ts'
import { resolveRgba, surfaceOf } from './styles.ts'

const DEFAULT_COLOR = '#3291ff'

const rgbCss = (c: readonly number[]): string =>
  `rgb(${Math.round((c[0] ?? 0) * 255)} ${Math.round((c[1] ?? 0) * 255)} ${Math.round((c[2] ?? 0) * 255)})`

/** What a frame of the picture is painted from: the flow's place (in loops) and whether the text stands still. */
export type Flow = { offset: number; still: boolean }

/** The picture's box in CSS px: the badge's with the room their canvas keeps around it. */
function boxOf(w: number, h: number): { width: number; height: number; x: number; top: number } {
  const room = badgeRoomOf(h)
  return { width: w + 2 * room.x, height: h + room.top + room.bottom, x: room.x, top: room.top }
}

/** Sizes and places the canvas (where the glass's own canvas is: it reads the picture at the same box) and returns its context. */
function layout(
  picture: HTMLCanvasElement,
  element: HTMLElement,
  w: number,
  h: number,
): CanvasRenderingContext2D | null {
  const win = element.ownerDocument.defaultView
  const dpr = win?.devicePixelRatio ?? 1
  const box = boxOf(w, h)
  const style = `left:${-box.x - element.clientLeft}px;top:${-box.top - element.clientTop}px;width:${box.width}px;height:${box.height}px`
  if (picture.getAttribute('style') !== style) picture.setAttribute('style', style)
  const pw = Math.max(1, Math.round(box.width * dpr))
  const ph = Math.max(1, Math.round(box.height * dpr))
  if (picture.width !== pw || picture.height !== ph) {
    picture.width = pw
    picture.height = ph
  }
  const ctx = picture.getContext('2d')
  if (ctx === null) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, pw, ph)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.translate(box.x, box.top)
  return ctx
}

/** The text of a row: centred, or flowing as their picture lays it out. */
function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: { w: number; h: number },
  look: { ink: string; dot: string },
  flow: { offset: number; still: boolean } | null,
): void {
  const mid = size.h / 2 + 0.5
  ctx.textBaseline = 'middle'
  ctx.fillStyle = look.ink
  if (flow === null) {
    ctx.textAlign = 'center'
    ctx.fillText(text, size.w / 2, mid)
    return
  }
  const span = ctx.measureText(text).width + 12
  ctx.textAlign = 'left'
  for (let x = -((flow.offset % 1) * span) - span; x < size.w + span; x += span) {
    ctx.fillStyle = look.ink
    ctx.fillText(text, x + 6, mid)
    ctx.fillStyle = look.dot
    ctx.fillRect(x - 2, size.h / 2 - 1.5, 4, 4)
  }
}

/**
 * Paints the badge's picture: false where the badge has no size to paint. A `count` (and a label
 * under reduced motion, `flow.still`) is centred; a `label` flows by `flow.offset`.
 */
export function paintPicture(
  picture: HTMLCanvasElement,
  element: HTMLElement,
  options: GlassBadgeOptions,
  flow: Flow,
): boolean {
  const w = element.offsetWidth
  const h = element.offsetHeight
  const win = element.ownerDocument.defaultView
  if (w < 2 || h < 2 || win === null) return false
  const ctx = layout(picture, element, w, h)
  if (ctx === null) return false
  const style = win.getComputedStyle(element)
  const box = boxOf(w, h)
  const paint = resolveRgba(
    style.getPropertyValue('--glass-badge-color').trim() || DEFAULT_COLOR,
    element.ownerDocument,
  )
  // The colour it sits on, then its own over it.
  ctx.fillStyle = rgbCss(surfaceOf(element.parentElement, win))
  ctx.fillRect(-box.x, -box.top, box.width, box.height)
  ctx.globalAlpha = Math.min(1, Math.max(0, options.tint ?? 0.82))
  ctx.fillStyle = rgbCss(paint)
  ctx.fillRect(-box.x, -box.top, box.width, box.height)
  ctx.globalAlpha = 1
  const text = badgeText(options)
  if (variantOf(options) === 'dot' || text === '') return true
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const still = variantOf(options) === 'count' || flow.still
  drawText(ctx, text, { w, h }, { ink: style.color, dot: options.dotColor ?? style.color }, still ? null : flow)
  return true
}

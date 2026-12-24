/*!
 * How a menu's glass and its button's are drawn as one, after glass-popup.tsx of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, 1517fee: measure, carry, and the two lenses of `opening: 'grow'`). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What goes with the glass of a growing popup, for glass.css to draw: the button's label, which goes as the glass leaves
 * it, the popup's shadow, and its content, which comes into focus under the glass. All of it is custom properties, written
 * after everything has been measured, and taken off again.
 */

import { MENU, smooth, type Box, type Rounded } from './popup-grow.ts'
import type { Frame } from './popup-parts.ts'

/** How far out of the button the shape is when its shadow is whole, in px. */
const LIFTED = 48

/** A blur of the content thinner than this many device px is left out: WebKit draws a clipped, hardly blurred box with a line down its side. */
const THINNEST = 2

const LABEL = ['--glass-label', '--glass-label-blur']
const PLACE = ['--glass-at-x', '--glass-at-y']
const SHADOW = ['--glass-grown-inset', '--glass-grown-radius', '--glass-grown-shadow']
const CONTENT = [
  '--glass-content-filter',
  '--glass-content-zoom',
  '--glass-content-ride',
  '--glass-content-x',
  '--glass-content-y',
  '--glass-cut-top',
  '--glass-cut-right',
  '--glass-cut-bottom',
  '--glass-cut-left',
  '--glass-cut-radius',
]

/** (Written only when it changes: each write has the page work out the element's style again.) */
export function set(element: HTMLElement, name: string, value: string): void {
  if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value)
}

const round = (v: number): string => v.toFixed(1)

/**
 * Each part of the content learns where it lies in the popup, once: they come out of the glass as one. The box they fill
 * together, in the popup's own px; null: there is nothing in it.
 */
export function layContent(popup: HTMLElement): Box | null {
  const parts = [...popup.children].filter(
    (child): child is HTMLElement => child instanceof HTMLElement && !(child instanceof HTMLCanvasElement),
  )
  const at = parts.map(
    ({ offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h }) => [x, y, x + w, y + h] as const,
  )
  parts.forEach((part, i) => {
    PLACE.forEach((name, axis) => {
      part.style.setProperty(name, `${at[i]?.[axis] ?? 0}px`)
    })
  })
  if (at.length === 0) return null
  const left = Math.min(...at.map(([x]) => x))
  const top = Math.min(...at.map(([, y]) => y))
  const width = Math.max(...at.map(([, , right]) => right)) - left
  return { left, top, width, height: Math.max(...at.map(([, , , bottom]) => bottom)) - top }
}

export function dropShadow(popup: HTMLElement): void {
  for (const name of SHADOW) popup.style.removeProperty(name)
}

/** Nothing of it is left. */
export function putDown(button: HTMLElement, popup: HTMLElement): void {
  delete button.dataset['glassLeaving']
  delete button.dataset['glassCovered']
  for (const name of LABEL) button.style.removeProperty(name)
  dropShadow(popup)
  for (const name of CONTENT) popup.style.removeProperty(name)
  for (const child of popup.children)
    if (child instanceof HTMLElement) for (const name of PLACE) child.style.removeProperty(name)
}

/** The button has gone into the popup's glass, all at once (glass.css), or is back. */
export function cover(button: HTMLElement, on: boolean): void {
  if (!on) delete button.dataset['glassCovered']
  else if (button.dataset['glassCovered'] !== 'grown') button.dataset['glassCovered'] = 'grown'
}

/** What follows the glass: the button's label, the popup's content and its shadow. */
export function carry(button: HTMLElement, element: HTMLElement, frame: Frame, content: number): void {
  const { body, popup, shape, at, whole } = frame
  const { hx, hy } = shape
  const away = smooth(MENU.label.from, MENU.label.until, at)
  button.toggleAttribute('data-glass-leaving', away > 0 && !whole)
  cover(button, whole)
  set(button, '--glass-label', (1 - away).toFixed(3))
  set(button, '--glass-label-blur', `${(MENU.label.blur * away).toFixed(2)}px`)
  castShadow(element, popup, shape, smooth(0, LIFTED, 2 * Math.max(hx - body.hx, hy - body.hy)))
  // The content lies under the glass, a little larger than it is until the glass has landed, from the edge by the button.
  // It is cut to the glass, which may be smaller than it on some side, and soft while it comes and goes.
  const soft = MENU.content.blur * (1 - content)
  softContent(element, content, soft * frame.button.look.dpr >= THINNEST ? soft : 0)
  if (content > 0) cutContent(element, frame)
}

/** The popup's shadow is that of the surface on its way, `out` (0 to 1) as strong as it will be. */
export function castShadow(element: HTMLElement, popup: Box, { cx, cy, hx, hy, r }: Rounded, out: number): void {
  const [left, top] = [cx - hx - popup.left, cy - hy - popup.top]
  const sides = [top, popup.width - left - 2 * hx, popup.height - top - 2 * hy, left]
  set(element, '--glass-grown-inset', sides.map((v) => `${round(v)}px`).join(' '))
  set(element, '--glass-grown-radius', `${round(r)}px`)
  set(element, '--glass-grown-shadow', out.toFixed(3))
}

/** How much of the content shows, how blurred it is (px), and what light falls on it (a CSS filter). */
export function softContent(element: HTMLElement, shown: number, blur: number, lit = ''): void {
  const parts = [lit, shown === 1 ? '' : `opacity(${shown.toFixed(3)})`, blur > 0 ? `blur(${round(blur)}px)` : '']
  set(element, '--glass-content-filter', parts.filter(Boolean).join(' ') || 'none')
}

/** The content on its way: how much larger, and from which point (glass.css has each part take its share). */
function cutContent(element: HTMLElement, { popup, shape, at }: Frame): void {
  const { alongY, dir } = shape
  const { zoom, zoomFrom } = MENU.content
  const z = 1 + zoom * (1 - Math.max(0, (at - zoomFrom) / (1 - zoomFrom))) ** 1.5
  const from = dir > 0 ? 0 : 1
  const about = [popup.width * (alongY ? 0.5 : from), popup.height * (alongY ? from : 0.5)] as const
  placeContent(element, popup, shape, { about, zoom: [z, z], moved: [0, 0] })
}

/** The content `zoom` as large each way about a point of the popup, that point `moved` (px), and cut to the surface. */
export function placeContent(
  element: HTMLElement,
  popup: Box,
  { cx, cy, hx, hy, r }: Rounded,
  { about, zoom, moved }: Record<'about' | 'zoom' | 'moved', readonly [number, number]>,
): void {
  const [ox, oy] = about
  const [zx, zy] = zoom
  // (Where a point of the page lies in the content, before it is larger and moved.)
  const x = (at: number): string => `${round(ox + (at - popup.left - moved[0] - ox) / zx)}px`
  const y = (at: number): string => `${round(oy + (at - popup.top - moved[1] - oy) / zy)}px`
  set(element, '--glass-content-zoom', zx === zy ? zx.toFixed(4) : `${zx.toFixed(4)} ${zy.toFixed(4)}`)
  set(element, '--glass-content-ride', `${moved[0].toFixed(2)}px ${moved[1].toFixed(2)}px`)
  set(element, '--glass-content-x', `${round(ox)}px`)
  set(element, '--glass-content-y', `${round(oy)}px`)
  set(element, '--glass-cut-top', y(cy - hy))
  set(element, '--glass-cut-right', x(cx + hx))
  set(element, '--glass-cut-bottom', y(cy + hy))
  set(element, '--glass-cut-left', x(cx - hx))
  set(element, '--glass-cut-radius', zx === zy ? `${round(r / zx)}px` : `${round(r / zx)}px / ${round(r / zy)}px`)
}

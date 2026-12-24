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

import { MENU, smooth } from './popup-grow.ts'
import type { Frame } from './popup-parts.ts'

/** How far out of the button the shape is when its shadow is whole, in px. */
const LIFTED = 48

/** A blur of the content thinner than this many device px is left out: WebKit draws a clipped, hardly blurred box with a line down its side. */
const THINNEST = 2

const LABEL = ['--glass-label', '--glass-label-blur']
const PLACE = ['--glass-at-x', '--glass-at-y']
const CONTENT = [
  '--glass-grown-inset',
  '--glass-grown-radius',
  '--glass-grown-shadow',
  '--glass-content-filter',
  '--glass-content-zoom',
  '--glass-content-x',
  '--glass-content-y',
  '--glass-cut-top',
  '--glass-cut-right',
  '--glass-cut-bottom',
  '--glass-cut-left',
  '--glass-cut-radius',
]

/** (Written only when it changes: each write has the page work out the element's style again.) */
function set(element: HTMLElement, name: string, value: string): void {
  if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value)
}

const round = (v: number): string => v.toFixed(1)

/** Each part of the content learns where it lies in the popup, once: they come out of the glass as one. */
export function layContent(popup: HTMLElement): void {
  const parts = [...popup.children].filter(
    (child): child is HTMLElement => child instanceof HTMLElement && !(child instanceof HTMLCanvasElement),
  )
  const at = parts.map((part) => [part.offsetLeft, part.offsetTop])
  parts.forEach((part, i) => {
    PLACE.forEach((name, axis) => {
      part.style.setProperty(name, `${at[i]?.[axis] ?? 0}px`)
    })
  })
}

/** Nothing of it is left. */
export function putDown(button: HTMLElement, popup: HTMLElement): void {
  delete button.dataset['glassLeaving']
  delete button.dataset['glassCovered']
  for (const name of LABEL) button.style.removeProperty(name)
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
  const { cx, cy, hx, hy, r } = shape
  const away = smooth(MENU.label.from, MENU.label.until, at)
  button.toggleAttribute('data-glass-leaving', away > 0 && !whole)
  cover(button, whole)
  set(button, '--glass-label', (1 - away).toFixed(3))
  set(button, '--glass-label-blur', `${(MENU.label.blur * away).toFixed(2)}px`)
  const [left, top] = [cx - hx - popup.left, cy - hy - popup.top]
  const [right, bottom] = [left + 2 * hx, top + 2 * hy]
  const out = smooth(0, LIFTED, 2 * Math.max(hx - body.hx, hy - body.hy))
  const sides = [top, popup.width - right, popup.height - bottom, left]
  set(element, '--glass-grown-inset', sides.map((v) => `${round(v)}px`).join(' '))
  set(element, '--glass-grown-radius', `${round(r)}px`)
  set(element, '--glass-grown-shadow', out.toFixed(3))
  // The content lies under the glass, a little larger than it is until the glass has landed, from the edge by the button.
  // It is cut to the glass, which may be smaller than it on some side, and soft while it comes and goes.
  const soft = MENU.content.blur * (1 - content)
  const blur = soft * frame.button.look.dpr >= THINNEST ? ` blur(${round(soft)}px)` : ''
  set(element, '--glass-content-filter', content === 1 ? 'none' : `opacity(${content.toFixed(3)})${blur}`)
  if (content > 0) cutContent(element, frame)
}

/** The content on its way: how much larger, from which point, and where the glass cuts it (glass.css has each part take its share). */
function cutContent(element: HTMLElement, { popup, shape, at }: Frame): void {
  const { cx, cy, hx, hy, r, alongY, dir } = shape
  const [left, top] = [cx - hx - popup.left, cy - hy - popup.top]
  const [right, bottom] = [left + 2 * hx, top + 2 * hy]
  const { zoom, zoomFrom } = MENU.content
  const z = 1 + zoom * (1 - Math.max(0, (at - zoomFrom) / (1 - zoomFrom))) ** 1.5
  const from = dir > 0 ? 0 : 1
  const ox = popup.width * (alongY ? 0.5 : from)
  const oy = popup.height * (alongY ? from : 0.5)
  set(element, '--glass-content-zoom', z.toFixed(4))
  set(element, '--glass-content-x', `${round(ox)}px`)
  set(element, '--glass-content-y', `${round(oy)}px`)
  set(element, '--glass-cut-top', `${round(oy + (top - oy) / z)}px`)
  set(element, '--glass-cut-right', `${round(ox + (right - ox) / z)}px`)
  set(element, '--glass-cut-bottom', `${round(oy + (bottom - oy) / z)}px`)
  set(element, '--glass-cut-left', `${round(ox + (left - ox) / z)}px`)
  set(element, '--glass-cut-radius', `${round(r / z)}px`)
}

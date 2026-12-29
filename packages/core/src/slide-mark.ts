/*!
 * Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass, ce60ac1). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in switch-shader.ts.
 */

import { geometryOf, type Geometry } from './slide-motion.ts'
import type { GlassSlideToConfirmOptions, Parts } from './slide-options.ts'

/** The instruction: the element's own text (not the icon, which is a child of it that the thumb takes). */
export function textOf(element: HTMLElement, icon: Node | undefined): string {
  return [...element.childNodes]
    .filter((node) => node !== icon)
    .map((node) => node.textContent ?? '')
    .join('')
    .trim()
}

/** The track as the page lays it out now; the copy of the label on the fill is as wide as the thumb's travel. */
export function measure(element: HTMLElement, parts: Parts): Geometry {
  const h = element.offsetHeight
  const d = parts.thumb.offsetWidth
  const geo = geometryOf(
    element.offsetWidth,
    h,
    d,
    Math.max(0, -parts.bed.offsetTop),
    Math.max(0, (h - d) / 2 - parts.fill.offsetTop),
  )
  parts.copy.style.width = `${geo.width - h}px`
  // The status stands beside the track once that has drawn in to its end: the rest of the slide is its room.
  parts.status.style.maxWidth = `${geo.width - h}px`
  return geo
}

/** The colours the element's own style gave before it was marked: what a colour option left out goes back to. */
const own = new WeakMap<HTMLElement, { color: string; ink: string }>()

/** Sets a custom property, or takes it off for an empty value. */
function colour(element: HTMLElement, name: string, value: string): void {
  if (value === '') element.style.removeProperty(name)
  else element.style.setProperty(name, value)
}

/** What a slide writes on its element, and takes off again. */
const MADE = [
  'glassTier',
  'glassMoving',
  'glassTraveling',
  'glassTone',
  'glassValue',
  'state',
  'disabled',
  'bare',
  'failed',
  'mirror',
]

/** Marks the element a slide to confirm (its size, colours and state for glass.css), and returns what puts it back as it was. */
export function mark(element: HTMLElement, options: GlassSlideToConfirmOptions): () => void {
  const { dataset } = element
  const hadMark = Object.hasOwn(dataset, 'glassSlideConfirm')
  const hadSize = Object.hasOwn(dataset, 'glassSize')
  const style = element.getAttribute('style')
  own.set(element, {
    color: element.style.getPropertyValue('--glass-slide-color'),
    ink: element.style.getPropertyValue('--glass-slide-ink'),
  })
  dataset['glassSlideConfirm'] = ''
  dataset['state'] = 'idle'
  update(element, options)
  return () => {
    for (const key of MADE) delete dataset[key]
    if (!hadMark) delete dataset['glassSlideConfirm']
    if (!hadSize) delete dataset['glassSize']
    if (style === null) element.removeAttribute('style')
    else element.setAttribute('style', style)
  }
}

/** What glass.css reads: the size, the colours, disabled, a bare track (no fill) and the mirror. */
export function update(element: HTMLElement, options: GlassSlideToConfirmOptions): void {
  const { dataset } = element
  dataset['glassSize'] = options.size ?? 'md'
  const base = own.get(element)
  colour(element, '--glass-slide-color', options.color ?? base?.color ?? '')
  colour(element, '--glass-slide-ink', options.ink ?? base?.ink ?? '')
  if (options.disabled === true) dataset['disabled'] = ''
  else delete dataset['disabled']
  if (options.fill === false) dataset['bare'] = ''
  else delete dataset['bare']
  if (options.mirror === true) dataset['mirror'] = ''
  else delete dataset['mirror']
}

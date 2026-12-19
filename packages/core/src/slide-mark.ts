/*!
 * Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass, ce60ac1). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in switch-shader.ts.
 */

import type { GlassSlideToConfirmOptions } from './slide-options.ts'

/** Marks the element a slide to confirm (its size, colours and state for glass.css), and returns what puts it back as it was. */
export function mark(element: HTMLElement, options: GlassSlideToConfirmOptions): () => void {
  const { dataset } = element
  const hadMark = Object.hasOwn(dataset, 'glassSlideConfirm')
  const hadSize = Object.hasOwn(dataset, 'glassSize')
  const style = element.getAttribute('style')
  dataset['glassSlideConfirm'] = ''
  dataset['state'] = 'idle'
  update(element, options)
  return () => {
    for (const key of ['glassTier', 'state', 'disabled', 'bare', 'failed']) delete dataset[key]
    if (!hadMark) delete dataset['glassSlideConfirm']
    if (!hadSize) delete dataset['glassSize']
    if (style === null) element.removeAttribute('style')
    else element.setAttribute('style', style)
  }
}

/** What glass.css reads: the size, the colours, disabled, and a bare track (no fill). */
export function update(element: HTMLElement, options: GlassSlideToConfirmOptions): void {
  const { dataset } = element
  dataset['glassSize'] = options.size ?? 'md'
  if (options.color !== undefined) element.style.setProperty('--glass-slide-color', options.color)
  if (options.ink !== undefined) element.style.setProperty('--glass-slide-ink', options.ink)
  if (options.disabled === true) dataset['disabled'] = ''
  else delete dataset['disabled']
  if (options.fill === false) dataset['bare'] = ''
  else delete dataset['bare']
}

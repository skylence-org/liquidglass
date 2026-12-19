/*!
 * Ported from Liquid Glass UI's GlassBadge (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-badge.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/** The parts of a badge that are not its glass (badge.ts): what it puts in the element, and the attributes it writes there. */

import { badgeHidden, badgeText, variantOf, type GlassBadgeOptions } from './badge-options.ts'

/**
 * The text for assistive technology (the element's own, if it has one already: a framework's), the
 * CSS badge (a flowing row, and a still text) and the picture the glass draws from.
 */
export type Parts = {
  text: HTMLElement
  ownsText: boolean
  flow: HTMLElement
  still: HTMLElement
  picture: HTMLCanvasElement
}

/** Puts a badge's parts in the element. */
export function buildParts(element: HTMLElement): Parts {
  const doc = element.ownerDocument
  const adopted = element.querySelector<HTMLElement>(':scope > [data-glass-badge-text]')
  const text = adopted ?? doc.createElement('span')
  const flow = doc.createElement('span')
  const still = doc.createElement('span')
  const picture = doc.createElement('canvas')
  text.dataset['glassBadgeText'] = ''
  for (const span of [flow, still]) {
    span.dataset['glassFallback'] = ''
    span.setAttribute('aria-hidden', 'true')
  }
  flow.dataset['glassBadgeFlow'] = ''
  still.dataset['glassBadgeStill'] = ''
  picture.dataset['glassBadgePicture'] = ''
  picture.setAttribute('aria-hidden', 'true')
  if (adopted === null) element.append(text)
  element.append(flow, still, picture)
  return { text, ownsText: adopted === null, flow, still, picture }
}

/** Takes a badge's parts out again (the text only where the badge made it). */
export function dropParts({ text, ownsText, flow, still, picture }: Parts): void {
  flow.remove()
  still.remove()
  picture.remove()
  if (ownsText) text.remove()
  else delete text.dataset['glassBadgeText']
}

/** The CSS badge's flowing row: four times "text ▪", moving half of its length in a loop. */
function marquee(doc: Document, text: string, dotColor: string | undefined): HTMLElement {
  const row = doc.createElement('span')
  row.dataset['glassBadgeMarquee'] = ''
  for (let i = 0; i < 4; i++) {
    const unit = doc.createElement('span')
    unit.dataset['glassBadgeUnit'] = ''
    const word = doc.createElement('span')
    word.textContent = text
    const dot = doc.createElement('span')
    dot.dataset['glassBadgeDot'] = ''
    if (dotColor !== undefined) dot.style.background = dotColor
    unit.append(word, dot)
    row.append(unit)
  }
  return row
}

/** Sets the text and the CSS badge for these options. Returns the attributes the element should have. */
export function renderParts(element: HTMLElement, parts: Parts, options: GlassBadgeOptions): [string, string | null][] {
  const variant = variantOf(options)
  const shown = badgeText(options)
  element.dataset['glassBadgeVariant'] = variant
  if (parts.ownsText && parts.text.textContent !== shown) parts.text.textContent = shown
  if (variant === 'label' && shown !== '') {
    parts.flow.replaceChildren(marquee(element.ownerDocument, shown, options.dotColor))
  } else parts.flow.replaceChildren()
  parts.still.textContent = shown
  // Its name and its role: a live region where it announces, an image where it is named, hidden where it is a dot alone.
  const named = options.ariaLabel !== undefined && options.ariaLabel !== ''
  const role = options.announce === true ? 'status' : named ? 'img' : null
  return [
    ['role', role],
    ['aria-label', named ? (options.ariaLabel ?? null) : null],
    ['aria-hidden', variant === 'dot' && role === null ? 'true' : null],
    ['hidden', badgeHidden(options) ? '' : null],
  ]
}

/** The attributes a badge writes on its element, and what puts each back as it was. */
export class Written {
  readonly #element: HTMLElement
  readonly #had = new Map<string, string | null>()

  constructor(element: HTMLElement) {
    this.#element = element
  }

  /** Writes these (a null removes it); the first write of each remembers what was there. */
  set(attributes: [string, string | null][]): void {
    const element = this.#element
    for (const [name, value] of attributes) {
      if (!this.#had.has(name)) {
        if (value === null) continue
        this.#had.set(name, element.getAttribute(name))
      }
      if (value === null) this.#put(name, this.#had.get(name) ?? null)
      else if (element.getAttribute(name) !== value) element.setAttribute(name, value)
    }
  }

  /** Puts every attribute back as it was. */
  restore(): void {
    for (const [name, had] of this.#had) this.#put(name, had)
    this.#had.clear()
  }

  #put(name: string, value: string | null): void {
    if (value === null) this.#element.removeAttribute(name)
    else this.#element.setAttribute(name, value)
  }
}

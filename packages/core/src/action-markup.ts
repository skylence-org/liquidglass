/*!
 * The markup of the action button: what GlassActionButton of Liquid Glass UI (github.com/bilalgursen/liquid-glass,
 * ce60ac1: glass-action-button.tsx) renders, as plain DOM. MIT License, Copyright (c) 2026 Bilal
 * Abdullah Gürşen; full notice in glass-shader.ts.
 */

const SVG = 'http://www.w3.org/2000/svg'

/** What the action button reads and writes on its element. */
export type ActionParts = {
  /** The label's box: its width follows the text. */
  label: HTMLElement
  /** The invisible copy of the label that is measured. */
  sizer: HTMLElement
  /** What is shown: the label, letter by letter. */
  text: HTMLElement
  /** The live region that says what has happened. */
  status: HTMLElement
}

function node<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  attributes: Record<string, string>,
  ...children: Node[]
): HTMLElementTagNameMap[K] {
  const made = doc.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value)
  made.append(...children)
  return made
}

/** An icon of the button: a 24 unit box of strokes, as theirs. */
function icon(doc: Document, attributes: Record<string, string>, paths: readonly Record<string, string>[]): SVGElement {
  const svg = doc.createElementNS(SVG, 'svg')
  const all: Record<string, string> = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    ...attributes,
  }
  for (const [name, value] of Object.entries(all)) svg.setAttribute(name, value)
  for (const path of paths) {
    const made = doc.createElementNS(SVG, 'path')
    for (const [name, value] of Object.entries(path)) made.setAttribute(name, value)
    svg.append(made)
  }
  return svg
}

/**
 * Builds the button's inside from its idle label: the label in its box, the spacer the droplet's
 * room is made of, the three icons (only the one of the state shows: glass.css), the name a
 * screen reader hears, and the live region.
 */
function build(element: HTMLElement, label: string): ActionParts {
  const doc = element.ownerDocument
  const sizer = node(doc, 'span', { 'data-glass-sizer': '' }, doc.createTextNode(label))
  const text = node(doc, 'span', { 'data-glass-text': '' }, doc.createTextNode(label))
  const box = node(doc, 'span', { 'aria-hidden': 'true', 'data-glass-label': '' }, sizer, text)
  const spacer = node(doc, 'span', { 'aria-hidden': 'true', 'data-glass-spacer': '' })
  const drop = node(
    doc,
    'span',
    { 'aria-hidden': 'true', 'data-glass-drop': '' },
    node(
      doc,
      'span',
      { 'data-glass-icon': '' },
      icon(doc, { 'stroke-width': '2' }, [{ d: 'M4 12h14' }, { d: 'm11 5 7 7-7 7' }]),
    ),
    node(
      doc,
      'span',
      { 'data-glass-spinner': '' },
      icon(doc, { 'stroke-width': '2.5', 'data-glass-spin': '' }, [{ d: 'M21 12a9 9 0 1 1-6.22-8.56' }]),
    ),
    node(
      doc,
      'span',
      { 'data-glass-check': '' },
      icon(doc, { 'stroke-width': '2.5' }, [{ 'data-glass-draw': '', d: 'M4.5 12.75l6 6 9-13.5' }]),
    ),
  )
  const status = node(doc, 'span', { role: 'status', 'data-glass-status': '' })
  element.replaceChildren(
    box,
    spacer,
    drop,
    node(doc, 'span', { 'data-glass-name': '' }, doc.createTextNode(label)),
    status,
  )
  return { label: box, sizer, text, status }
}

/**
 * The parts of a button that already has the markup (React and a server render it), or those of a
 * button with only its label in it, which gets the markup built (and the label put back by the
 * second function returned). The idle label comes from `label`, else from what is written.
 */
export function adopt(
  element: HTMLElement,
  label: string | undefined,
): { parts: ActionParts; idle: string; restore: () => void } {
  const part = (name: string): HTMLElement | null => element.querySelector<HTMLElement>(`[data-glass-${name}]`)
  const found = { label: part('label'), sizer: part('sizer'), text: part('text'), status: part('status') }
  if (found.label !== null && found.sizer !== null && found.text !== null && found.status !== null) {
    const idle = label ?? found.text.textContent
    return {
      parts: { label: found.label, sizer: found.sizer, text: found.text, status: found.status },
      idle,
      restore: () => {},
    }
  }
  const idle = label ?? element.textContent.trim()
  const before = [...element.childNodes]
  return {
    parts: build(element, idle),
    idle,
    restore: () => {
      element.replaceChildren(...before)
    },
  }
}

/** Marks the element an action button of this size, and returns what puts the marks back as they were found. */
export function remember(element: HTMLElement, size: string | undefined): () => void {
  const { dataset } = element
  const had = {
    marked: Object.hasOwn(dataset, 'glassActionButton'),
    button: Object.hasOwn(dataset, 'glassButton'),
    size: dataset['glassSize'],
  }
  dataset['glassActionButton'] = ''
  dataset['glassButton'] = ''
  dataset['glassSize'] = size ?? had.size ?? 'md'
  return () => {
    for (const name of ['state', 'glassDroplet', 'glassTouched']) delete dataset[name]
    for (const name of ['aria-busy', 'aria-disabled']) element.removeAttribute(name)
    if (!had.marked) delete dataset['glassActionButton']
    if (!had.button) delete dataset['glassButton']
    if (had.size === undefined) delete dataset['glassSize']
    else dataset['glassSize'] = had.size
  }
}

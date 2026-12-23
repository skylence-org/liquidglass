/*!
 * Ported from Liquid Glass UI's glass-sweep.ts (github.com/bilalgursen/liquid-glass, ce60ac1): the turn of
 * a page behind a wave, after glimm (glimm.dev, Noman Ijaz) and Distortion Waves (Jakub Antalik). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * What a sweep does to the page around it: the view transition's pictures placed by hand
 * (SWEEP_CSS), the page's own view transition names held off, what was pressed kept from a second
 * press, and a press that ended the transition handed on to what was under it.
 */

import { FIELD } from './lean-run.ts'

/** The attributes a sweep puts on the page: on the root while it plays, on what is named by the page itself, on the layers it draws, on what was pressed. */
export const FLAG = 'data-sweep'
export const UNNAMED = 'data-sweep-unnamed'
export const BAND = 'data-sweep-band'
export const KEPT = 'data-sweep-kept'
/** The box around a control that the lean leaves as it is. */
export const KEEP = 'data-sweep-keep'
/** What the glass leaves out of its own pictures of the page. */
export const SKIPPED = 'data-glass-skip'
/** For a promise that is not waited on: nothing to do with its failure. */
export const ignore = (): null => null

/** Whether a sweep is on the screen: one at a time. `generation` counts the sweeps that have played. */
export const state: { playing: boolean; generation: number } = { playing: false, generation: 0 }

/** A sweep begins: its number, which is the latest until another begins. */
export const newSweep = (): number => ++state.generation

/**
 * The view transition's pictures, placed by hand: the browser's cross-fade is off, the old page
 * stays in front of the new one (the sweep cuts it to what is ahead of the band or the wave), and the
 * lean and the band are layers of their own that keep being drawn. What a ring comes out from under
 * (`data-sweep-kept`, for as long as the turn lasts) is a layer over the band: as it is on the new
 * page when it is still there, and as a picture of what it was when it is not. The pictures stay up
 * until the sweep ends the transition, and take no press. All of it holds only while a sweep is on the
 * screen (`html[data-sweep]`). Added to the page once, on the first sweep. The page's own view
 * transition names are held off by `unname` (`data-sweep-unnamed`), not by a rule on every element.
 */
export const SWEEP_CSS: string = `
html[data-sweep] { view-transition-name: root !important; }
html[data-sweep] [data-sweep-unnamed] { view-transition-name: none !important; }
html[data-sweep] [${FIELD}] { view-transition-name: sweep-lean !important; }
html[data-sweep] [data-sweep-band] { view-transition-name: sweep-band !important; }
html[data-sweep] [data-sweep-kept] { view-transition-name: sweep-keep !important; }
@keyframes sweep-hold { from { opacity: 1; } to { opacity: 1; } }
html[data-sweep]::view-transition { pointer-events: none; }
html[data-sweep]::view-transition-group(*) { animation: sweep-hold 86400s linear both; }
html[data-sweep]::view-transition-image-pair(*) { isolation: auto; }
html[data-sweep]::view-transition-old(*),
html[data-sweep]::view-transition-new(*) { animation: none; mix-blend-mode: normal; opacity: 1; }
html[data-sweep]::view-transition-old(root) { z-index: 2; }
html[data-sweep]::view-transition-new(root) { z-index: 1; }
html[data-sweep]::view-transition-group(sweep-lean) { z-index: 2147483645; }
html[data-sweep]::view-transition-group(sweep-band) { z-index: 2147483646; }
html[data-sweep]::view-transition-group(sweep-keep) { z-index: 2147483647; }
html[data-sweep]::view-transition-old(sweep-lean),
html[data-sweep]::view-transition-old(sweep-band),
html[data-sweep]::view-transition-old(sweep-keep) { display: none; }
html[data-sweep]::view-transition-old(sweep-keep):only-child { display: block; }
`

/** How long the new page may take to be there inside the transition (ms): the browser paints nothing while it waits. */
export const FREEZE = 200
/** How long a page that was late for the transition is waited for after it (ms): then the sweep goes on over whatever is there. */
export const PATIENCE = 4000
/** What ends the transition at once: the page under it is wanted. */
export const INPUT = ['pointerdown', 'wheel', 'keydown'] as const

/** The sweep's own CSS, added to the page once. */
export function bringCss(doc: Document): void {
  if (doc.querySelector('style[data-sweep-css]') !== null) return
  const css = doc.createElement('style')
  css.dataset['sweepCss'] = ''
  css.textContent = SWEEP_CSS
  doc.head.append(css)
}

/**
 * A `change` may swap the document itself (a router that replaces the body, what the head holds and the attributes of the
 * root, as Astro's does), and the sweep's stylesheet and canvas go with it: they are put on the page that came.
 */
export function bringBack(doc: Document, canvas: HTMLCanvasElement): void {
  bringCss(doc)
  if (!canvas.isConnected) doc.body.append(canvas)
}

/** The next element after the walk's one and all that is inside it, or null at the end. */
function past(walk: TreeWalker): Node | null {
  do {
    const next = walk.nextSibling()
    if (next !== null) return next
  } while (walk.parentNode() !== null)
  return null
}

/**
 * The page's own view transition names, held off while a sweep turns it, so that the page is one
 * picture: the elements that carry a name are found by their style and marked, and the sweep's CSS
 * takes the name off them; `marked` gathers them, the old page's and then the new one's, for
 * `rename`. What is inside an element that is not displayed is not looked at: none of it is in the
 * transition, whatever its name.
 */
export function unname(doc: Document, marked: Set<Element>): void {
  const win = doc.defaultView
  if (win === null) return
  const walk = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_ELEMENT)
  let node: Node | null = walk.nextNode()
  while (node instanceof Element) {
    let shown = true
    if (!marked.has(node) && !node.hasAttribute(FIELD) && !node.hasAttribute(BAND)) {
      const style = win.getComputedStyle(node)
      const name = style.getPropertyValue('view-transition-name')
      if (name !== '' && name !== 'none') {
        node.setAttribute(UNNAMED, '')
        marked.add(node)
      }
      shown = style.display !== 'none'
    }
    node = shown ? walk.nextNode() : past(walk)
  }
}

export function rename(marked: Set<Element>): void {
  for (const element of marked) element.removeAttribute(UNNAMED)
  marked.clear()
}

/** A press that ended the transition landed on its pictures: it is handed on to what was under it. */
export function handOn(press: PointerEvent): void {
  const onClick = (event: MouseEvent): void => {
    stop()
    if (event.target !== document.documentElement) return
    const target = document.elementFromPoint(press.clientX, press.clientY)
    if (!(target instanceof HTMLElement) || target === document.documentElement) return
    event.stopImmediatePropagation()
    target.closest<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]')?.focus({
      preventScroll: true,
    })
    target.click()
  }
  const timer = setTimeout(() => {
    stop()
  }, 1500)
  const stop = (): void => {
    clearTimeout(timer)
    removeEventListener('click', onClick, true)
  }
  addEventListener('click', onClick, true)
}

/** What was pressed takes no second press until the page has turned. It gets the focus back if it had it. */
export class Pressed {
  readonly #element: HTMLElement | null
  readonly #focused: HTMLElement | null

  constructor(keep: Element | undefined) {
    this.#element = keep instanceof HTMLElement ? keep : null
    const active = document.activeElement
    this.#focused = this.#element?.contains(active) === true && active instanceof HTMLElement ? active : null
    if (this.#element !== null) this.#element.inert = true
  }

  giveBack(): void {
    const element = this.#element
    if (element?.inert !== true) return
    element.inert = false
    if (this.#focused?.isConnected === true && document.activeElement === document.body)
      this.#focused.focus({ preventScroll: true })
  }
}

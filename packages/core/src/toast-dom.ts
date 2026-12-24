/** What a toaster builds on the page: its region, and each toast with its parts. */

import { createGlass, type Glass } from './glass.ts'
import type { Arrival } from './toast-gather.ts'
import { TOAST_BLUR, TOAST_TINT, toastOptics } from './toast-look.ts'
import { PausableTimer, type Place } from './toast-model.ts'
import type { GlassToasterSettings, GlassToastOptions, ToastType } from './toast-types.ts'

/** A toast the toaster keeps: its options, its element and what it needs while it lives. */
export type Entry = {
  id: string
  options: GlassToastOptions
  element: HTMLLIElement
  body: HTMLElement
  glass: Glass | null
  timer: PausableTimer | null
  height: number
  state: 'queued' | 'shown' | 'leaving'
  watch: ResizeObserver | null
  /** The page leaning in for it, until the toast goes. */
  arrival: Arrival | null
}

/** The pieces of the stack's region. */
export type Parts = {
  region: HTMLElement
  list: HTMLElement
  head: HTMLElement
  title: HTMLElement
  less: HTMLButtonElement
  clear: HTMLButtonElement
}

const SVG = 'http://www.w3.org/2000/svg'

const ICONS: Record<ToastType, string[]> = {
  default: [],
  success: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M8 12.5l2.75 2.75L16 9.5'],
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 11v5.5M12 7.75v.01'],
  warning: ['M12 4.5l8.5 14.5h-17z', 'M12 10.5v3.75M12 16.9v.01'],
  error: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M9 9l6 6M15 9l-6 6'],
  loading: ['M21 12a9 9 0 0 0-9-9'],
}

function icon(doc: Document, paths: readonly string[], size: string, strokeWidth: string): SVGSVGElement {
  const svg = doc.createElementNS(SVG, 'svg')
  const attributes = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': strokeWidth,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    class: size,
  }
  for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, value)
  for (const d of paths) {
    const path = doc.createElementNS(SVG, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

/** An element marked `data-<name>` (camelCase here), with its text. */
export function part<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  name: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = doc.createElement(tag)
  element.dataset[name] = ''
  if (text !== undefined) element.textContent = text
  return element
}

/** The arrow `less` folds into: towards the pile, up at the top of the screen and down at the bottom. */
const FOLD = { top: 'M6 15l6-6 6 6', bottom: 'M6 9l6 6 6-6' }

/** Gives a button of the header its word: its name at all times, and what it opens into. */
function name(button: HTMLButtonElement, word: string): void {
  if (button.getAttribute('aria-label') === word) return
  button.setAttribute('aria-label', word)
  const text = button.querySelector('[data-glass-word] > *')
  if (text !== null) text.textContent = word
}

/** The stack's region: a header for the open list, and the list of toasts. */
export function buildRegion(doc: Document): Parts {
  const region = part(doc, 'section', 'glassToaster')
  region.setAttribute('role', 'region')
  region.tabIndex = -1
  const list = part(doc, 'ol', 'glassToasterList')
  const head = part(doc, 'div', 'glassToasterHead')
  const title = part(doc, 'span', 'glassToasterTitle')
  const less = part(doc, 'button', 'glassToasterLess')
  const clear = part(doc, 'button', 'glassToasterClear')
  for (const [button, path] of [
    [less, FOLD.top],
    [clear, 'M6 6l12 12M18 6L6 18'],
  ] as const) {
    button.type = 'button'
    button.dataset['glassReveal'] = ''
    const word = part(doc, 'span', 'glassWord')
    word.append(doc.createElement('span'))
    button.append(word, icon(doc, [path], 'glass-toaster-mark', '2.5'))
  }
  head.append(title, less, clear)
  region.append(head, list)
  return { region, list, head, title, less, clear }
}

/** A toast's element, empty: the card glass's marks, its corner button and its body. */
export function buildToast(
  doc: Document,
  tint: number,
  blur: number,
  closeLabel: string,
  onClose: () => void,
): { element: HTMLLIElement; body: HTMLElement } {
  const element = part(doc, 'li', 'glassToast')
  element.dataset['glassCard'] = ''
  element.dataset['entering'] = ''
  element.setAttribute('aria-atomic', 'true')
  const cover = `${Math.min(1, Math.max(0, tint)) * 100}%`
  element.style.setProperty('--glass-card-tint', cover)
  element.style.setProperty('--glass-card-tint-dark', cover)
  element.style.setProperty('--glass-card-blur', `${Math.max(0, blur)}px`)
  const body = part(doc, 'div', 'glassToastBody')
  const close = part(doc, 'button', 'glassToastClose')
  close.type = 'button'
  close.setAttribute('aria-label', closeLabel)
  close.append(icon(doc, ['M6 6l12 12M18 6L6 18'], 'glass-toast-cross', '2.75'))
  close.addEventListener('click', onClose)
  element.append(body, close)
  return { element, body }
}

/** Writes what a toast says into its body: icon, title, description and action; and how a screen reader says it. */
export function fillToast(doc: Document, entry: Entry, onAction: () => void): void {
  const { options, element, body } = entry
  const type = options.type ?? 'default'
  element.dataset['type'] = type
  // An error or a warning interrupts a screen reader; the rest wait their turn.
  const urgent = type === 'error' || type === 'warning'
  element.setAttribute('role', urgent ? 'alert' : 'status')
  element.setAttribute('aria-live', urgent ? 'assertive' : 'polite')
  body.replaceChildren()
  const paths = ICONS[type]
  if (paths.length > 0) {
    const mark = part(doc, 'span', 'glassToastIcon')
    mark.append(icon(doc, paths, 'glass-toast-svg', '2'))
    body.append(mark)
  }
  const text = part(doc, 'div', 'glassToastText')
  if (options.title !== undefined) text.append(part(doc, 'div', 'glassToastTitle', options.title))
  if (options.description !== undefined) text.append(part(doc, 'div', 'glassToastDescription', options.description))
  body.append(text)
  if (options.action === undefined) return
  const button = part(doc, 'button', 'glassToastAction', options.action.label)
  button.type = 'button'
  button.addEventListener('click', onAction)
  body.append(button)
}

/** The region's side, align, offset, name and the words of its header, from the settings. */
export function paintRegion(
  { region, title, less, clear }: Parts,
  settings: GlassToasterSettings,
  word: (name: 'close' | 'less' | 'clear' | 'region') => string,
): void {
  const side = settings.side ?? 'top'
  region.dataset['side'] = side
  region.dataset['align'] = settings.align ?? 'end'
  region.style.setProperty('--glass-toaster-offset', `${Math.max(0, settings.offset ?? 16)}px`)
  region.setAttribute('aria-label', word('region'))
  title.textContent = settings.title ?? ''
  name(less, word('less'))
  name(clear, word('clear'))
  less.querySelector('path')?.setAttribute('d', FOLD[side])
}

/** Writes where each showing toast stands (newest first) and how tall the stack is. */
export function placeToasts(
  { region, head, clear }: Parts,
  visible: readonly Entry[],
  places: readonly Place[],
  height: number,
  open: boolean,
): void {
  if (open) region.dataset['open'] = ''
  else delete region.dataset['open']
  region.style.setProperty('--glass-toaster-height', `${height}px`)
  head.hidden = !open
  head.inert = !open
  // (A list that is cleared goes from under the pointer: the next one starts with the cross.)
  if (!open) delete clear.dataset['glassOpen']
  visible.forEach((entry, index) => {
    const place = places[index]
    if (place === undefined) return
    const { style, dataset } = entry.element
    style.setProperty('--glass-toast-shift', `${place.shift}px`)
    style.setProperty('--glass-toast-scale', String(place.scale))
    style.setProperty('--glass-toast-order', String(place.order))
    style.setProperty('--glass-toast-height', `${place.height}px`)
    if (index === 0) dataset['front'] = ''
    else delete dataset['front']
    // A toast behind the newest in a pile says nothing and cannot be reached until the pile opens.
    entry.element.inert = !open && index > 0
  })
}

/** The glass of a toast that is in the page: card glass with a toast's optics. */
export function glaze(element: HTMLElement, settings: GlassToasterSettings): Glass {
  const { tint = TOAST_TINT, blur = TOAST_BLUR, optics, backdrop, live, tier } = settings
  return createGlass(element, {
    kind: 'card',
    tint,
    blur,
    optics: toastOptics(optics, tint),
    ...(backdrop === undefined ? {} : { backdrop }),
    ...(live === undefined ? {} : { live }),
    ...(tier === undefined ? {} : { tier }),
  })
}

/** The time a toast stays, or none: a toast that is loading, or has no time, stays until it is closed. */
export function timerFor(entry: Entry, settings: GlassToasterSettings, done: () => void): PausableTimer | null {
  const own = entry.options.duration ?? settings.duration ?? 5000
  const stays = entry.options.type === 'loading' || own <= 0 || !Number.isFinite(own)
  return stays ? null : new PausableTimer(own, done)
}

/** A toast begins to leave: its timer stops, it is out of reach, and a swipe says which way it goes. */
export function markLeaving(entry: Entry, exit: { x: number; y: number } | undefined): void {
  entry.timer?.stop()
  entry.element.dataset['ending'] = ''
  entry.element.inert = true
  if (exit === undefined) return
  entry.element.style.setProperty('--glass-toast-exit-x', String(exit.x))
  entry.element.style.setProperty('--glass-toast-exit-y', String(exit.y))
}

/** A toast waiting to be shown. */
export function newEntry(id: string, options: GlassToastOptions, element: HTMLLIElement, body: HTMLElement): Entry {
  return {
    id,
    options: { ...options, id },
    element,
    body,
    glass: null,
    timer: null,
    height: 0,
    state: 'queued',
    watch: null,
    arrival: null,
  }
}

/** Puts the region in the document, in the top layer where the browser has one. */
export function mountRegion(container: HTMLElement, region: HTMLElement): void {
  const popover = 'showPopover' in region
  if (popover) region.setAttribute('popover', 'manual')
  container.append(region)
  if (popover && typeof region.showPopover === 'function') region.showPopover()
}

/** The toast an event target is in. */
export function toastIn(entries: readonly Entry[], target: EventTarget | null): Entry | undefined {
  const own = target instanceof Element ? target.closest('[data-glass-toast]') : null
  return entries.find((e) => e.element === own)
}

/** `onChange` is called when a toast's body changes height; the toast's own height is kept up to date first. */
export function watchHeight(win: Window & typeof globalThis, entry: Entry, onChange: () => void): ResizeObserver {
  const watch = new win.ResizeObserver(() => {
    const next = entry.body.offsetHeight
    if (next === entry.height) return
    entry.height = next
    onChange()
  })
  watch.observe(entry.body)
  return watch
}

/** Takes a toast's observer, glass and element away. */
export function discard(entry: Entry): void {
  entry.arrival?.cancel()
  entry.arrival = null
  entry.watch?.disconnect()
  entry.glass?.destroy()
  entry.element.remove()
}

/** How long a toast takes to leave (ms): the CSS transition's, and the time it is kept for. */
export const LEAVE_MS = 200

/** The words a toaster says by default. */
export const WORDS = { close: 'Close', less: 'Show less', clear: 'Clear', region: 'Notifications' }

/*!
 * The behaviour and drawing of Liquid Glass UI's Switch (github.com/bilalgursen/liquid-glass, ce60ac1:
 * controls/Switch.tsx and the loop, cursor light and pointer light of controls/glass/runtime.ts).
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in switch-shader.ts.
 */

/**
 * The pointer and the keys over a page with switches (switch.ts), heard as their renderer hears
 * them: any pointer moving brings the cursor light in, a held pointer lights the switch it presses
 * (the beam), and Space or Enter lights the focused one.
 */

import type { FrameLoop } from './frames.ts'
import { watchTheme } from './styles.ts'

/** A switch, as the page tells it what happened. */
export type Lit = {
  /** Space or Enter went down (`down`) or up, with this element focused. */
  keyed(focused: Element | null, down: boolean): void
  /** The held pointer let go. */
  lifted(): void
  /** A pointer went down somewhere: the next frame looks whether it lights the switch. */
  poke(): void
}

/** The pointer held down: where it is, what it is over, its id (-1: none). */
export type Beam = { x: number; y: number; over: EventTarget | null; id: number }

export type SwitchPage = { views: Set<Lit>; beam: Beam; stop(): void }

const pages = new WeakMap<Document, SwitchPage>()

/** The page's listeners, made for its first switch; `stop` takes them off. */
export function pageOf(doc: Document, loop: FrameLoop): SwitchPage {
  const found = pages.get(doc)
  if (found !== undefined) return found
  const views = new Set<Lit>()
  const beam: Beam = { x: 0, y: 0, over: null, id: -1 }
  const offs = listen(doc, loop, views, beam)
  const page: SwitchPage = {
    views,
    beam,
    stop: () => {
      for (const off of offs) off()
      pages.delete(doc)
    },
  }
  pages.set(doc, page)
  return page
}

/** The beam of the page `doc`, if it has switches. */
export const beamOf = (doc: Document): Beam | undefined => pages.get(doc)?.beam

function listen(doc: Document, loop: FrameLoop, views: Set<Lit>, beam: Beam): (() => void)[] {
  const win = doc.defaultView
  if (win === null) return []
  const passive = { capture: true, passive: true }
  const move = (event: PointerEvent): void => {
    Object.assign(loop.cursor, { x: event.clientX, y: event.clientY, active: true })
    loop.moved()
    if (event.pointerId === beam.id) Object.assign(beam, { x: event.clientX, y: event.clientY, over: event.target })
  }
  const down = (event: PointerEvent): void => {
    if (event.button !== 0) return
    Object.assign(beam, { x: event.clientX, y: event.clientY, over: event.target, id: event.pointerId })
    for (const view of views) view.poke()
  }
  const up = (event: PointerEvent): void => {
    if (event.pointerId !== beam.id) return
    beam.id = -1
    for (const view of views) view.lifted()
  }
  // Scrolling moves the switches under a still cursor; a pointer leaving the page takes the light away.
  const moved = (): void => {
    loop.moved()
  }
  const left = (): void => {
    loop.cursor.active = false
    loop.moved()
  }
  const on = onWindow(win)
  doc.documentElement.addEventListener('pointerleave', left)
  return [
    on('pointermove', move, passive),
    on('pointerdown', down, passive),
    on('pointerup', up, passive),
    on('pointercancel', up, passive),
    ...keys(win, doc, views),
    on('scroll', moved, passive),
    () => {
      doc.documentElement.removeEventListener('pointerleave', left)
    },
  ]
}

/** Space or Enter lights the focused switch while it is down; focus going lets every key light go. */
function keys(win: Window, doc: Document, views: Set<Lit>): (() => void)[] {
  const key = (event: KeyboardEvent): void => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    const pressed = event.type === 'keydown'
    if (pressed && event.repeat) return
    for (const view of views) view.keyed(doc.activeElement, pressed)
  }
  const blurred = (): void => {
    for (const view of views) view.keyed(null, false)
  }
  const on = onWindow(win)
  return [
    on('keydown', key, { capture: true }),
    on('keyup', key, { capture: true }),
    on('focusout', blurred, { capture: true }),
  ]
}

/** Adds a listener to `win`; returns what takes it off. */
const onWindow =
  (win: Window) =>
  <K extends keyof WindowEventMap>(
    type: K,
    listener: (event: WindowEventMap[K]) => void,
    options: AddEventListenerOptions,
  ): (() => void) => {
    win.addEventListener(type, listener, options)
    return () => {
      win.removeEventListener(type, listener, options)
    }
  }

/**
 * Tells `changed` when the canvas comes on screen or leaves it (true, false), and when the page's
 * theme switches (null). Returns what stops it.
 */
export function watchScreen(canvas: Element, changed: (visible: boolean | null) => void): () => void {
  const doc = canvas.ownerDocument
  const win = doc.defaultView
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) changed(entry.isIntersecting)
  })
  seen.observe(canvas)
  const restyle = (): void => {
    changed(null)
  }
  const themes = new MutationObserver(restyle)
  themes.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'], subtree: true })
  // (A class or a style is only watched on <html> and <body>: a watch on the subtree would hear every re-render.)
  const unwatch = win === null ? undefined : watchTheme(doc, win, restyle)
  return () => {
    seen.disconnect()
    themes.disconnect()
    unwatch?.()
  }
}

const UNLIT = ':disabled, [data-disabled], [aria-disabled="true"], :has(> input:disabled)'

/**
 * Where the held pointer (`beam`) is over a switch's lens (centre and half size in design units,
 * `unit` CSS px each, in its canvas), from the lens's centre in CSS px; null when it is not, or
 * when the switch is disabled.
 */
export function hitOf(
  beam: Beam | undefined,
  canvas: HTMLCanvasElement,
  element: HTMLElement,
  lens: { x: number; y: number; hx: number; hy: number },
  unit: number,
): { x: number; y: number } | null {
  if (beam === undefined || lens.hx <= 0 || beam.id === -1) return null
  const rect = canvas.getBoundingClientRect()
  const x = beam.x - (rect.left + lens.x * unit)
  const y = beam.y - (rect.top + lens.y * unit)
  const over =
    Math.abs(x) <= lens.hx * unit &&
    Math.abs(y) <= lens.hy * unit &&
    beam.over instanceof Node &&
    element.contains(beam.over) &&
    !element.matches(UNLIT)
  return over ? { x, y } : null
}

/**
 * What a hand does to a date reel: a press, a drag, a flick, a tap, the wheel, the keys and a typed
 * number. They turn the reel (date-reel-model.ts) and tell the picker when the user chose a value.
 */

import type { GlassDateReelOptions } from './date-reel-options.ts'
import { DATE_REEL, dragPosition, release, settle, shorterWay, tapRows, wheel, type Reel } from './date-reel-model.ts'
import { indexOf, valueAt, land, type ReelType } from './date-reel-value.ts'
import { drawView, showInput, type View } from './date-reel-view.ts'

/** What the gestures need of the picker they turn the reels of. */
export type ReelHost = {
  readonly element: HTMLElement
  readonly win: Window & typeof globalThis
  readonly options: GlassDateReelOptions
  readonly views: Map<ReelType, View>
  reduced: boolean
  wake(): void
  /** The user chose `value` on the reel of `view`. */
  accept(view: View, value: number): void
}

/** A picker that is read-only or disabled is not turned. */
const locked = (host: ReelHost): boolean => host.options.disabled === true || host.options.readOnly === true

function press(host: ReelHost, view: View, e: PointerEvent): void {
  if (host.options.disabled === true || e.button !== 0) return
  // The press focuses the input (for the keyboard) without a caret, a selection or the focus ring: a press marks it, and the ring waits for a key.
  e.preventDefault()
  view.input.dataset['pressed'] = ''
  view.input.focus({ preventScroll: true })
  if (locked(host)) return
  view.el.setPointerCapture(e.pointerId)
  view.reel.motion = 'drag'
  view.reel.wait = 0
  view.drag = {
    y0: e.clientY,
    pos0: view.reel.pos,
    samples: [{ t: host.win.performance.now(), y: e.clientY }],
    moved: 0,
    pointer: e.pointerId,
  }
  host.element.dataset['dragging'] = ''
}

function move(host: ReelHost, view: View, e: PointerEvent): void {
  const { drag } = view
  if (drag === null || drag.pointer !== e.pointerId) return
  drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y0))
  drag.samples.push({ t: host.win.performance.now(), y: e.clientY })
  if (drag.samples.length > 8) drag.samples.shift()
  // One row per row of arc at the band: the drum's face moves with the finger.
  view.reel.pos = dragPosition(view.reel.spec, drag.pos0 - (e.clientY - drag.y0) / DATE_REEL.drag)
  drawView(view)
}

/** The finger's speed over its last moves (60 ms), in entries a second: none if it had stopped. */
function speedOf(samples: readonly { t: number; y: number }[], now: number): number {
  const recent = samples.filter((s) => now - s.t < 60)
  const first = recent[0]
  const end = recent.at(-1)
  if (first === undefined || end === undefined) return 0
  const span = (end.t - first.t) / 1000
  return span > 0.004 ? -((end.y - first.y) / DATE_REEL.drag) / span : 0
}

function lift(host: ReelHost, view: View, e: PointerEvent): void {
  const { drag, reel } = view
  if (drag === null || drag.pointer !== e.pointerId) return
  view.drag = null
  delete host.element.dataset['dragging']
  // A tap off the band turns the entry that was tapped in.
  if (drag.moved < 4 && e.type === 'pointerup') {
    const box = view.el.getBoundingClientRect()
    settle(reel, land(reel.spec, reel.pos + tapRows(e.clientY - (box.top + box.height / 2))), { commit: true })
  } else {
    release(reel, speedOf(drag.samples, host.win.performance.now()))
  }
  host.wake()
}

function turn(host: ReelHost, view: View, e: WheelEvent): void {
  if (locked(host)) return
  e.preventDefault()
  const lines = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
  const dy = e.deltaMode === 2 ? e.deltaY * view.el.clientHeight : lines
  wheel(view.reel, dy / DATE_REEL.wheel)
  host.wake()
}

/** Takes the reel to an entry (an index, counted from where the reel is going) on the spring, and the value there at once. */
function jump(host: ReelHost, view: View, target: number): void {
  settle(view.reel, target)
  host.accept(view, valueAt(view.reel.spec, target))
  host.wake()
}

/** Where a key takes a reel (an index from the reel's own first entry, or the steps from where it is), or null. */
function keyTarget(reel: Reel, name: string): { to: number; by: number | null } | null {
  const { spec } = reel
  const at = indexOf(spec, reel.value)
  const steps: Record<string, number | undefined> = {
    ArrowUp: 1,
    ArrowDown: -1,
    PageUp: spec.page,
    PageDown: -spec.page,
  }
  const by = steps[name]
  if (by !== undefined) return { to: at + by, by }
  if (name === 'Home') return { to: 0, by: null }
  return name === 'End' ? { to: spec.count - 1, by: null } : null
}

function key(host: ReelHost, view: View, e: KeyboardEvent): void {
  delete view.input.dataset['pressed']
  if (locked(host)) return
  const { reel } = view
  const { spec } = reel
  const found = keyTarget(reel, e.key)
  if (found === null) return
  e.preventDefault()
  const last = spec.count - 1
  const at = indexOf(spec, reel.value)
  if (spec.cyclic) {
    // A reel that goes round goes on round; Home and End are its first and last entry, the shorter way.
    jump(host, view, found.by === null ? shorterWay(reel, valueAt(spec, found.to)) : reel.target + found.by)
    return
  }
  const to = Math.max(0, Math.min(last, found.to))
  if (to !== at) jump(host, view, to)
}

/** A number typed into the input: the reel goes to the nearest entry it names, once it names one. */
function typed(host: ReelHost, view: View): void {
  view.typing = true
  const n = view.input.valueAsNumber
  const { spec } = view.reel
  if (!Number.isFinite(n) || n < spec.min || n > spec.min + (spec.count - 1) * spec.step) return
  const value = valueAt(spec, indexOf(spec, n))
  if (value === view.reel.value) return
  settle(view.reel, shorterWay(view.reel, value))
  host.accept(view, value)
  host.wake()
}

function leave(view: View): void {
  delete view.input.dataset['pressed']
  view.typing = false
  showInput(view)
}

/** Listens for a hand on the reel of `view` (the pointer and the wheel), until `signal` aborts. */
function wireHand(host: ReelHost, view: View, signal: AbortSignal): void {
  const { el } = view
  const lifted = (e: Event): void => {
    if (e instanceof PointerEvent) lift(host, view, e)
  }
  el.addEventListener(
    'pointerdown',
    (e) => {
      press(host, view, e)
    },
    { signal },
  )
  el.addEventListener(
    'pointermove',
    (e) => {
      move(host, view, e)
    },
    { signal },
  )
  el.addEventListener('pointerup', lifted, { signal })
  el.addEventListener('pointercancel', lifted, { signal })
  el.addEventListener(
    'wheel',
    (e) => {
      turn(host, view, e)
    },
    { signal, passive: false },
  )
}

/** Listens for the keyboard on the reel's input, until `signal` aborts. */
export function wire(host: ReelHost, view: View, signal: AbortSignal): void {
  const { input } = view
  wireHand(host, view, signal)
  input.addEventListener(
    'keydown',
    (e) => {
      key(host, view, e)
    },
    { signal },
  )
  input.addEventListener(
    'input',
    () => {
      typed(host, view)
    },
    { signal },
  )
  input.addEventListener(
    'blur',
    () => {
      leave(view)
    },
    { signal },
  )
}

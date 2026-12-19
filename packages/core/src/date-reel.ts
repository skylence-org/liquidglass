/**
 * A date and time picker of wheels that turn through one band across them: Liquid Glass UI's
 * GlassDateReel (github.com/bilalgursen/liquid-glass, ce60ac1: glass-date-reel.tsx). Not glass: a
 * flat band, no renderer and no picture of the page, so it is the same with WebGL2 off. Every reel
 * has a number input over it (a spinbutton: the keyboard, typing, focus and the accessibility tree
 * are the browser's) and the reels are drawn under it; the value is an ISO string.
 */

import { wire, type ReelHost } from './date-reel-gestures.ts'
import { DATE_REEL, makeReel, REEL_HEIGHT, settle, shorterWay, stepReel } from './date-reel-model.ts'
import type { GlassDateReel, GlassDateReelOptions } from './date-reel-options.ts'
import {
  change,
  clampFields,
  formatValue,
  indexOf,
  land,
  nowFields,
  parseValue,
  reelChange,
  reelsOf,
  reelValue,
  specOf,
  valueAt,
  type DateReelMode,
  type Fields,
  type ReelType,
  type SpecSetup,
} from './date-reel-value.ts'
import { buildView, drawView, showInput, type View } from './date-reel-view.ts'
import { pageLanguage, watchIntro, watchLanguage, watchMotion } from './date-reel-watch.ts'

export type { GlassDateReel, GlassDateReelOptions } from './date-reel-options.ts'

const NAMES: Record<ReelType, string> = {
  month: 'Month',
  day: 'Day',
  year: 'Year',
  hour: 'Hour',
  minute: 'Minute',
  dayPeriod: 'AM/PM',
}

class Picker implements ReelHost {
  readonly views = new Map<ReelType, View>()
  readonly stop = new AbortController()
  readonly win: Window & typeof globalThis
  readonly mode: DateReelMode
  readonly min: Fields | null
  readonly max: Fields | null
  readonly step: number
  fields: Fields
  chosen: boolean
  raf = 0
  last = 0
  reduced = false
  hour12 = false
  setup: SpecSetup = { locale: undefined, hour12: false, minuteStep: 1, years: [0, 0] }
  hidden: HTMLInputElement | null = null
  /** What stops the watching of the page. */
  watchers: (() => void)[] = []
  /** The attributes the picker put on the element: the ones it takes off. */
  added: string[] = []
  /** What the element held before the reels: put back when they go. */
  readonly found: Node[]

  constructor(
    readonly element: HTMLElement,
    readonly options: GlassDateReelOptions,
  ) {
    this.win = element.ownerDocument.defaultView ?? window
    this.found = [...element.childNodes]
    this.mode = options.mode ?? 'datetime'
    this.step = options.minuteStep ?? 1
    this.min = parseValue(this.mode, options.min)
    this.max = parseValue(this.mode, options.max)
    const start = parseValue(this.mode, options.value)
    this.chosen = start !== null
    this.fields = clampFields(this.mode, start ?? nowFields(this.step, new Date()), this.min, this.max)
  }

  // ---- Making the reels ----

  /** (Re)builds the reels for a language: the entries are named, ordered and counted by it. */
  build(locale: string): void {
    const { mode, fields, options } = this
    const { hourCycle } = options
    this.hour12 =
      hourCycle === undefined
        ? new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12 === true
        : hourCycle === 12
    const thisYear = new Date().getFullYear()
    const years: [number, number] = [this.min?.year ?? thisYear - 100, this.max?.year ?? thisYear + 20]
    this.setup = { locale, hour12: this.hour12, minuteStep: this.step, years }
    this.views.clear()
    const doc = this.element.ownerDocument
    const band = doc.createElement('span')
    band.dataset['glassDateReelBand'] = ''
    band.setAttribute('aria-hidden', 'true')
    Object.assign(band.style, { top: `${REEL_HEIGHT / 2 - DATE_REEL.row / 2}px`, height: `${DATE_REEL.row}px` })
    this.element.replaceChildren(band)
    for (const type of reelsOf(mode, locale, this.hour12)) {
      const widest = specOf(type, this.setup, { year: 2024, month: 1 })
      const names = Array.from({ length: Math.min(widest.count, 400) }, (_, i) =>
        widest.label(widest.min + i * widest.step),
      )
      const reel = makeReel(specOf(type, this.setup, fields), reelValue(type, fields, this.hour12))
      const view = buildView(doc, reel, names, NAMES[type])
      this.views.set(type, view)
      this.element.append(view.el)
      wire(this, view, this.stop.signal)
      showInput(view)
      drawView(view)
    }
    this.hidden = null
    if (options.name !== undefined) this.hidden = this.makeHidden(doc, options.name, options.form)
    this.lock()
  }

  makeHidden(doc: Document, name: string, form: string | undefined): HTMLInputElement {
    const hidden = doc.createElement('input')
    hidden.type = 'hidden'
    hidden.name = name
    if (form !== undefined) hidden.setAttribute('form', form)
    this.element.append(hidden)
    hidden.value = this.value ?? ''
    return hidden
  }

  /** Disabled and read-only, on the element and its inputs. */
  lock(): void {
    const { disabled = false, readOnly = false } = this.options
    this.element.toggleAttribute('data-disabled', disabled)
    for (const v of this.views.values()) {
      v.input.disabled = disabled
      v.input.readOnly = readOnly
    }
  }

  get value(): string | null {
    return this.chosen ? formatValue(this.mode, this.fields) : null
  }

  // ---- The loop ----

  wake(): void {
    if (this.raf !== 0) return
    this.last = this.win.performance.now()
    this.raf = this.win.requestAnimationFrame(this.frame)
  }

  frame = (now: number): void => {
    this.raf = 0
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    let moving = false
    for (const view of this.views.values()) {
      const step = stepReel(view.reel, dt, this.reduced)
      if (step.moving) moving = true
      drawView(view)
      if (step.landed !== null) this.accept(view, step.landed)
    }
    if (moving) this.wake()
  }

  // ---- The value ----

  /** The user chose `value` on a reel: the value changes, and the reels that follow from it turn. */
  accept(view: View, value: number): void {
    const { type } = view.reel.spec
    const was = this.value
    const next = change(this.fields, reelChange(type, value, this.fields, this.hour12))
    view.reel.value = value
    this.fields = clampFields(this.mode, next, this.min, this.max)
    this.chosen = true
    this.follow(DATE_REEL.spring)
    if (this.hidden !== null) this.hidden.value = this.value ?? ''
    const now = this.value
    if (now !== null && now !== was) this.options.onValueChange?.(now)
  }

  /**
   * Turns every reel whose value is no longer the fields' one. A reel that is still turning to an entry the
   * user chose holds that value (it is committed when it lands), so it is left alone: a value that changes
   * elsewhere does not snap it back.
   */
  follow(pace: { omega: number; zeta: number }): void {
    let order = 0
    for (const view of this.views.values()) {
      const { reel } = view
      if (reel.spec.type === 'day') this.refreshDays(view)
      const want = reelValue(reel.spec.type, this.fields, this.hour12)
      showInput(view)
      if (reel.value === want) continue
      reel.value = want
      showInput(view)
      if (reel.motion === 'drag') continue
      settle(reel, shorterWay(reel, want), { wait: order * DATE_REEL.stagger, pace })
      order++
      this.wake()
    }
  }

  /** A month with fewer days: the day reel has fewer entries. */
  refreshDays(view: View): void {
    const spec = specOf('day', this.setup, this.fields)
    if (spec.count === view.reel.spec.count) return
    view.reel.spec = spec
    if (view.reel.motion !== 'rest') return
    const at = land(spec, indexOf(spec, Math.min(view.reel.value, spec.count)))
    Object.assign(view.reel, { pos: at, target: at })
    view.reel.spring.x = at
    view.reel.value = valueAt(spec, at)
    drawView(view)
  }

  setValue(text: string | null): void {
    const parsed = parseValue(this.mode, text)
    if (parsed === null) return
    const next = clampFields(this.mode, parsed, this.min, this.max)
    const same = formatValue(this.mode, next) === formatValue(this.mode, this.fields)
    this.chosen = true
    if (this.hidden !== null) this.hidden.value = this.value ?? ''
    if (same) return
    this.fields = next
    this.follow(DATE_REEL.set)
  }

  destroy(): void {
    this.stop.abort()
    this.win.cancelAnimationFrame(this.raf)
    for (const undo of this.watchers) undo()
    this.element.replaceChildren(...this.found)
    for (const name of ['data-dragging', 'data-intro', 'data-disabled', ...this.added])
      this.element.removeAttribute(name)
  }
}

/**
 * Makes the picker of the element: reels of the date and the time that turn through a band, each with
 * an input over it for the keyboard, typing and assistive technology. The element is the group (give it
 * an `aria-label`, or `aria-labelledby`); what it holds is replaced, and put back by `destroy`.
 */
export function createDateReel(element: HTMLElement, options: GlassDateReelOptions = {}): GlassDateReel {
  const picker = new Picker(element, options)
  for (const [name, value] of [
    ['data-glass-date-reel', ''],
    ['role', 'group'],
  ] as const) {
    if (element.hasAttribute(name)) continue
    element.setAttribute(name, value)
    picker.added.push(name)
  }
  watchMotion(picker, picker.stop.signal)
  const doc = element.ownerDocument
  picker.build(options.locale ?? pageLanguage(doc))
  picker.watchers.push(watchIntro(picker))
  if (options.locale === undefined) {
    picker.watchers.push(
      watchLanguage(picker, () => {
        picker.build(pageLanguage(doc))
      }),
    )
  }
  return {
    get value() {
      return picker.value
    },
    setValue: (value) => {
      picker.setValue(value)
    },
    destroy: () => {
      picker.destroy()
    },
  }
}

/**
 * Toasts, written for this project (Liquid Glass UI's GlassToast leans on a behaviour library that
 * is not here): a queue, timers that wait under the pointer and the focus, a pile that opens into
 * a list, a swipe, and a live region for each toast. A toast is card glass (toast-look.ts): the css
 * tier over arbitrary page content, webgl2 when you pass a `backdrop`.
 */

import { watchReveal } from './button-group-reveal.ts'
import { trackPromise } from './toast-promise.ts'
import {
  buildRegion,
  buildToast,
  discard,
  LEAVE_MS,
  WORDS,
  fillToast,
  glaze,
  markLeaving,
  mountRegion,
  newEntry,
  paintRegion,
  placeToasts,
  toastIn,
  watchHeight,
  timerFor,
  type Entry,
  type Parts,
} from './toast-dom.ts'
import { loadGather, meet, type Arrival } from './toast-gather.ts'
import { watchHold, watchKeys, watchSwipe, type Controls } from './toast-input.ts'
import { TOAST_BLUR, TOAST_TINT } from './toast-look.ts'
import { HEAD, placeStack } from './toast-model.ts'
import type {
  GlassToaster,
  GlassToasterOptions,
  GlassToasterSettings,
  GlassToastOptions,
  PromiseMessages,
  ToastCloseReason,
} from './toast-types.ts'

/**
 * Puts a stack of toasts on the page. It stands in the top layer where the browser has popovers,
 * fixed to `side` and `align`, and shows nothing until `show` is called.
 */
export function createToaster(options: GlassToasterOptions = {}): GlassToaster {
  return new Toaster(options)
}

class Toaster implements GlassToaster {
  readonly element: HTMLElement
  readonly #parts: Parts
  readonly #doc: Document
  readonly #win: Window & typeof globalThis
  readonly #reduced: MediaQueryList
  readonly #entries: Entry[] = []
  readonly #stop: () => void
  #settings: GlassToasterSettings
  #counter = 0
  #internal = false
  #held = { pointer: false, focus: false }
  #destroyed = false

  constructor(given: GlassToasterOptions) {
    const { container = document.body, ...settings } = given
    this.#settings = settings
    this.#doc = container.ownerDocument
    this.#win = this.#doc.defaultView ?? window
    this.#reduced = this.#win.matchMedia('(prefers-reduced-motion: reduce)')
    this.#parts = buildRegion(this.#doc)
    this.element = this.#parts.region
    mountRegion(container, this.element)
    if (settings.gather !== false) void loadGather()
    this.#parts.less.addEventListener('click', this.#fold)
    this.#parts.clear.addEventListener('click', this.#clear)
    const swipe = watchSwipe(this.element, this.#controls())
    const stops = [
      swipe.stop,
      watchReveal(this.#parts.head),
      watchHold(this.element, this.#controls(), swipe.dragged),
      watchKeys(this.element, this.#controls(), () =>
        this.#settings.shortcut === undefined ? 'F6' : this.#settings.shortcut,
      ),
    ]
    this.#stop = () => {
      for (const stop of stops) stop()
    }
    this.#paint()
    this.#layout()
  }

  get count(): number {
    return this.#entries.filter((e) => e.state !== 'leaving').length
  }

  show(toast: string | GlassToastOptions): string {
    if (this.#destroyed) throw new Error('This toaster has been destroyed.')
    const given: GlassToastOptions = typeof toast === 'string' ? { title: toast } : { ...toast }
    const known = given.id === undefined ? undefined : this.#find(given.id)
    if (known !== undefined && known.state !== 'leaving') {
      this.update(known.id, given)
      return known.id
    }
    this.#counter += 1
    const id = given.id ?? `glass-toast-${this.#counter}`
    const { element, body } = buildToast(
      this.#doc,
      this.#settings.tint ?? TOAST_TINT,
      this.#settings.blur ?? TOAST_BLUR,
      this.#word('close'),
      () => {
        this.#close(id, 'dismiss')
      },
    )
    const entry = newEntry(id, given, element, body)
    this.#entries.push(entry)
    this.#fill(entry)
    this.#promote()
    return id
  }

  update(id: string, patch: Omit<GlassToastOptions, 'id'>): void {
    const entry = this.#find(id)
    if (entry === undefined || entry.state === 'leaving') return
    entry.options = { ...entry.options, ...patch }
    this.#fill(entry)
    this.#start(entry)
    entry.height = entry.body.offsetHeight
    this.#layout()
    this.#wait()
  }

  dismiss(id?: string): void {
    this.#close(id, 'dismiss')
  }

  promise<T>(promise: Promise<T>, messages: PromiseMessages<T>): Promise<T> {
    return trackPromise(this, promise, messages)
  }

  setExpanded(expanded: boolean): void {
    if (expanded === this.#expanded()) return
    if (this.#settings.expanded === undefined) this.#internal = expanded
    this.#settings.onExpandedChange?.(expanded)
    this.#layout()
  }

  configure(settings: Parameters<GlassToaster['configure']>[0]): void {
    const all = Object.entries({ ...this.#settings, ...settings })
    // Only what is undefined is taken out.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    this.#settings = Object.fromEntries(all.filter(([, value]) => value !== undefined)) as GlassToasterSettings
    this.#paint()
    if (this.#settings.gather !== false) void loadGather()
    this.#promote()
    this.#layout()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    this.#stop()
    this.#parts.less.removeEventListener('click', this.#fold)
    this.#parts.clear.removeEventListener('click', this.#clear)
    for (const entry of this.#entries.toReversed()) {
      entry.timer?.stop()
      this.#remove(entry)
    }
    this.element.remove()
  }

  readonly #fold = (): void => {
    this.setExpanded(false)
  }

  readonly #clear = (): void => {
    this.#close(undefined, 'cleared')
  }

  #controls(): Controls {
    return {
      side: () => this.#settings.side ?? 'top',
      align: () => this.#settings.align ?? 'end',
      count: () => this.#shown().length,
      open: () => this.#expanded(),
      setExpanded: (expanded) => {
        this.setExpanded(expanded)
      },
      hold: (by, on) => {
        this.#held[by] = on
        this.#wait()
      },
      toastAt: (target, fallback) => {
        const found = toastIn(this.#shown(), target)
        return (found ?? (fallback ? this.#shown()[0] : undefined))?.id
      },
      close: (id, reason, exit) => {
        this.#close(id, reason, exit)
      },
    }
  }

  #word(name: keyof typeof WORDS): string {
    return this.#settings.labels?.[name] ?? WORDS[name]
  }

  /** The showing toasts, newest first. */
  #shown(): Entry[] {
    return this.#entries.filter((e) => e.state === 'shown').toReversed()
  }

  #expanded(): boolean {
    return this.#settings.expanded ?? this.#internal
  }

  #find(id: string): Entry | undefined {
    return this.#entries.find((e) => e.id === id)
  }

  #paint(): void {
    paintRegion(this.#parts, this.#settings, (name) => this.#word(name))
    for (const entry of this.#entries) {
      entry.element.querySelector('[data-glass-toast-close]')?.setAttribute('aria-label', this.#word('close'))
    }
  }

  #layout(): void {
    const visible = this.#shown()
    const open = this.#expanded() && visible.length > 1
    const under = this.#settings.side !== 'bottom'
    const { places, height } = placeStack(
      visible.map((e) => e.height),
      open,
      open && under ? HEAD : 0,
    )
    placeToasts(this.#parts, visible, places, open && !under ? height + HEAD : height, open)
  }

  /** The timers wait while the pointer or the focus is on the stack. */
  #wait(): void {
    const held = this.#held.pointer || this.#held.focus
    for (const entry of this.#entries) {
      if (entry.state !== 'shown') continue
      if (held) entry.timer?.pause()
      else entry.timer?.resume()
    }
  }

  #start(entry: Entry): void {
    entry.timer?.stop()
    entry.timer = timerFor(entry, this.#settings, () => {
      this.#close(entry.id, 'timeout')
    })
  }

  #fill(entry: Entry): void {
    fillToast(this.#doc, entry, () => {
      entry.options.action?.onAction()
      this.#close(entry.id, 'action')
    })
  }

  /** Brings the toasts that were waiting in, as far as there is room. */
  #promote(): void {
    const room = Math.max(1, this.#settings.maxVisible ?? 3) - this.#shown().length
    for (const entry of this.#entries.filter((e) => e.state === 'queued').slice(0, Math.max(0, room))) {
      entry.state = 'shown'
      this.#parts.list.append(entry.element)
      entry.height = entry.body.offsetHeight
      entry.watch = watchHeight(this.#win, entry, () => {
        this.#layout()
      })
      entry.glass = glaze(entry.element, this.#settings)
      this.#start(entry)
      this.#layout()
      entry.element.getBoundingClientRect()
      entry.arrival = this.#meet(entry)
      if (entry.arrival === null) this.#rise(entry)
      this.#wait()
    }
  }

  /**
   * The page leans in towards the newest toast as it arrives, and the toast comes up on that lean's
   * timeline. Null where nothing leans (not the newest, `gather` off, reduced motion, no WebGL2):
   * the toast comes up at once.
   */
  #meet(entry: Entry): Arrival | null {
    if (this.#settings.gather === false || this.#reduced.matches || entry.element.dataset['front'] === undefined)
      return null
    const side = this.#settings.side ?? 'top'
    return meet(this.#win, { region: this.element, element: entry.element, side }, () => {
      this.#rise(entry)
    })
  }

  #rise(entry: Entry): void {
    delete entry.element.dataset['entering']
  }

  #remove(entry: Entry): void {
    discard(entry)
    const at = this.#entries.indexOf(entry)
    if (at !== -1) this.#entries.splice(at, 1)
  }

  /** Sends a toast (every toast, with no id) away, and makes room for those that were waiting. */
  #close(id: string | undefined, reason: ToastCloseReason, exit?: { x: number; y: number }): void {
    const targets = id === undefined ? this.#entries.toReversed() : this.#entries.filter((e) => e.id === id)
    for (const entry of targets) {
      if (entry.state === 'leaving') continue
      const queued = entry.state === 'queued'
      entry.state = 'leaving'
      entry.arrival?.cancel()
      entry.arrival = null
      markLeaving(entry, exit)
      entry.options.onClose?.(id === undefined ? 'cleared' : reason)
      if (queued || this.#reduced.matches) this.#remove(entry)
      else
        this.#win.setTimeout(() => {
          this.#remove(entry)
        }, LEAVE_MS)
    }
    this.#promote()
    if (this.#shown().length < 2 && this.#settings.expanded === undefined) this.#internal = false
    this.#layout()
    this.#wait()
  }
}

/*!
 * The behaviour of Liquid Glass UI's GlassInputError (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-input.tsx), on the native field. MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen;
 * full notice in glass-shader.ts.
 */

import { ERROR } from './input-look.ts'

export type GlassInputErrorOptions = {
  /** The field's input. Default: the first `<input>` in the anchor's parent (put the anchor right after the field). */
  input?: HTMLInputElement | undefined
  /**
   * When the message is the one for what is wrong: a validity flag (`'valueMissing'`, `'typeMismatch'`…),
   * `true` for an error of your own (the input marked `aria-invalid="true"`), or left out for any problem.
   */
  match?: keyof ValidityState | true | undefined
  /** How long the pill stays before it goes up and out, in ms; `0` keeps it while the value is wrong. The message stays for screen readers either way. Default 2000. */
  hideAfter?: number | undefined
  /** Called with `true` as a pill comes in and `false` as the last one starts to go, on the same frame: the pill takes no room, so this is how what is below it makes room. */
  onShownChange?: ((shown: boolean) => void) | undefined
}

export type GlassInputError = {
  /** Whether a pill is showing (one that is not on its way out). */
  readonly shown: boolean
  /** Takes the pills and the listeners off, and leaves the anchor as it was. Safe to call twice. */
  destroy(): void
}

const errors = new WeakMap<HTMLElement, GlassInputError>()
let counter = 0

/**
 * motion's spring for `bounce` and `visualDuration`, as Web Animations take it: a `linear()` curve
 * and the time it takes to settle. Stiffness (2π / (1.2 × visualDuration))², damping
 * 2 × (1 − bounce) × √stiffness, mass 1: motion's own conversion. It overshoots (scale past 1, the
 * pill a little above its place), as motion's does.
 */
export function springCurve(bounce: number, visualDuration: number): { ms: number; easing: string } {
  const omega = (2 * Math.PI) / (visualDuration * 1.2)
  const zeta = Math.min(1, Math.max(0.05, 1 - bounce))
  const damped = omega * Math.sqrt(Math.max(1e-6, 1 - zeta * zeta))
  const left = (t: number): number =>
    Math.exp(-zeta * omega * t) * (Math.cos(damped * t) + ((zeta * omega) / damped) * Math.sin(damped * t))
  // Settled once what is left of the way is under a thousandth, for good.
  const seconds = Math.log(1000 * Math.hypot(1, (zeta * omega) / damped)) / (zeta * omega)
  const steps = 48
  const points = Array.from({ length: steps + 1 }, (_, i) =>
    (i === steps ? 1 : 1 - left((seconds * i) / steps)).toFixed(4),
  )
  return { ms: Math.round(seconds * 1000), easing: `linear(${points.join(', ')})` }
}

/**
 * Makes the message of a field that failed its check of `anchor`: a pill that rises in under the
 * field (ERROR), goes up and out of a blur `hideAfter` ms later, and comes in anew on every failed
 * submit. The anchor holds the message as its text, which stays in the page for screen readers
 * (described by, on the input) while the value is wrong; the pill is a picture of it that comes
 * and goes on its own time. The anchor takes no room: the pill floats over what is below it, as a
 * tooltip does. Put it right after the field: `<div data-glass-error>Enter your email.</div>`.
 */
export function createInputError(anchor: HTMLElement, options: GlassInputErrorOptions = {}): GlassInputError {
  const existing = errors.get(anchor)
  if (existing !== undefined) return existing
  const input = options.input ?? anchor.parentElement?.querySelector('input') ?? null
  if (input === null) throw new Error('createInputError: no <input> to describe')
  const view = new ErrorView(anchor, input, options)
  errors.set(anchor, view)
  return view
}

const reduced = (win: Window): boolean => win.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Starts an animation on the frame it was asked for (its time counts from that frame's start), not on the next one, and never more than a frame back. */
function begin(animation: Animation, win: Window): Animation {
  const time = animation.timeline?.currentTime
  if (time !== null && time !== undefined) animation.startTime = Math.max(Number(time), win.performance.now() - 16)
  return animation
}

type Pill = { node: HTMLElement; leaving: boolean; arrival: Animation | null; leave: Animation | null }

class ErrorView implements GlassInputError {
  readonly #anchor: HTMLElement
  readonly #input: HTMLInputElement
  readonly #match: GlassInputErrorOptions['match']
  readonly #hideAfter: number
  readonly #tell: GlassInputErrorOptions['onShownChange']
  readonly #layer: HTMLElement
  /** The message in the page: the anchor's own text element, or one made around its text. */
  readonly #carrier: HTMLElement
  readonly #made: boolean
  readonly #id: string
  readonly #had: { hidden: boolean | 'until-found'; describedby: string | null }
  readonly #offs: (() => void)[] = []
  #pills: Pill[] = []
  #born = Number.NEGATIVE_INFINITY
  #timer: ReturnType<typeof setTimeout> | undefined
  #told = false
  #destroyed = false

  constructor(anchor: HTMLElement, input: HTMLInputElement, options: GlassInputErrorOptions) {
    this.#anchor = anchor
    this.#input = input
    this.#match = options.match
    this.#hideAfter = options.hideAfter ?? ERROR.hideAfter
    this.#tell = options.onShownChange
    this.#id = `glass-error-${++counter}`
    const given = anchor.querySelector<HTMLElement>('[data-glass-error-text]')
    this.#made = given === null
    this.#carrier = given ?? anchor.ownerDocument.createElement('span')
    if (given === null) {
      this.#carrier.dataset['glassErrorText'] = ''
      this.#carrier.append(...anchor.childNodes)
      anchor.append(this.#carrier)
    }
    this.#had = { hidden: this.#carrier.hidden, describedby: input.getAttribute('aria-describedby') }
    if (this.#carrier.id === '') this.#carrier.id = this.#id
    this.#carrier.hidden = true
    anchor.dataset['glassError'] = ''
    this.#layer = anchor.ownerDocument.createElement('div')
    this.#layer.setAttribute('aria-hidden', 'true')
    this.#layer.dataset['glassErrorPills'] = ''
    anchor.append(this.#layer)
    const watch = new MutationObserver(this.#marked)
    watch.observe(input, { attributes: true, attributeFilter: ['aria-invalid'] })
    input.addEventListener('invalid', this.#failed)
    input.addEventListener('input', this.#edited)
    this.#offs.push(
      () => {
        watch.disconnect()
      },
      () => {
        input.removeEventListener('invalid', this.#failed)
      },
      () => {
        input.removeEventListener('input', this.#edited)
      },
    )
    if (input.getAttribute('aria-invalid') === 'true' && this.#mine()) this.#replace(true)
  }

  get shown(): boolean {
    return this.#pills.some((p) => !p.leaving)
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    errors.delete(this.#anchor)
    clearTimeout(this.#timer)
    for (const off of this.#offs) off()
    for (const pill of this.#pills) pill.node.remove()
    this.#pills = []
    this.#layer.remove()
    this.#describe(false)
    this.#carrier.hidden = this.#had.hidden
    if (this.#made) this.#carrier.replaceWith(...this.#carrier.childNodes)
    delete this.#anchor.dataset['glassError']
  }

  /** Whether this message is the one for what is wrong now. */
  #mine(): boolean {
    const { validity } = this.#input
    const match = this.#match
    const own = this.#input.getAttribute('aria-invalid') === 'true'
    if (match === undefined) return !validity.valid || own
    if (match === true) return own
    return validity[match]
  }

  /** The message is in the page (and the input described by it) while it is the one for what is wrong. */
  #describe(on: boolean): void {
    this.#carrier.hidden = !on
    const ids = (this.#had.describedby ?? '').split(' ').filter((id) => id !== '')
    if (on) ids.push(this.#carrier.id)
    if (ids.length > 0) this.#input.setAttribute('aria-describedby', ids.join(' '))
    else this.#input.removeAttribute('aria-describedby')
  }

  /** A failed submit brings the pill in at once, on the frame of the field's shake (one submit can send `invalid` twice: the second is let go). */
  readonly #failed = (): void => {
    if (this.#mine() && performance.now() - this.#born > 100) this.#replace(true)
  }

  readonly #marked = (): void => {
    if (this.#mine()) {
      if (!this.shown && performance.now() - this.#born > 150) this.#replace(true)
    } else this.#replace(false)
  }

  /** The value is right again (and not otherwise marked): the pill goes. */
  readonly #edited = (): void => {
    if (!this.#mine()) this.#replace(false)
  }

  /** Every pill showing goes, and, with `on`, a new one comes in its place. */
  #replace(on: boolean): void {
    clearTimeout(this.#timer)
    for (const pill of this.#pills) if (!pill.leaving) this.#out(pill)
    this.#describe(on)
    if (on) {
      this.#born = performance.now()
      this.#in()
      if (this.#hideAfter > 0) {
        const newest = this.#pills.at(-1)
        this.#timer = setTimeout(() => {
          if (newest !== undefined && !newest.leaving) {
            this.#out(newest)
            this.#announce()
          }
        }, this.#hideAfter)
      }
    }
    this.#announce()
  }

  /** Whether a pill is showing, told as it changes. */
  #announce(): void {
    const shown = this.shown
    if (shown === this.#told) return
    this.#told = shown
    this.#tell?.(shown)
  }

  #in(): void {
    const win = this.#anchor.ownerDocument.defaultView
    const node = this.#anchor.ownerDocument.createElement('span')
    node.dataset['glassErrorPill'] = ''
    node.textContent = this.#carrier.textContent
    this.#layer.append(node)
    const pill: Pill = { node, leaving: false, arrival: null, leave: null }
    this.#pills.push(pill)
    if (win === null) return
    const { from, spring } = ERROR
    const curve = springCurve(spring.bounce, spring.visualDuration)
    pill.arrival = reduced(win)
      ? node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' })
      : begin(
          node.animate(
            [
              { opacity: 0, transform: `translateY(${from.y}px) scale(${from.scale})`, filter: `blur(${from.blur}px)` },
              { opacity: 1, transform: 'translateY(0px) scale(1)', filter: 'blur(0px)' },
            ],
            { duration: curve.ms, easing: curve.easing },
          ),
          win,
        )
  }

  /** Out: up, larger and into a blur, from wherever it is (also halfway in). */
  #out(pill: Pill): void {
    pill.leaving = true
    const win = this.#anchor.ownerDocument.defaultView
    const { node } = pill
    const { leave } = ERROR
    const coming = pill.arrival
    if (coming !== null && coming.playState !== 'finished') coming.commitStyles()
    coming?.cancel()
    if (win === null) {
      node.remove()
      return
    }
    pill.leave = reduced(win)
      ? node.animate([{ opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' })
      : begin(
          node.animate(
            [
              {
                opacity: 0,
                transform: `translateY(${leave.y}px) scale(${leave.scale})`,
                filter: `blur(${leave.blur}px)`,
              },
            ],
            { duration: leave.ms, easing: leave.ease, fill: 'forwards' },
          ),
          win,
        )
    pill.leave.onfinish = () => {
      node.remove()
      this.#pills = this.#pills.filter((p) => p !== pill)
    }
  }
}

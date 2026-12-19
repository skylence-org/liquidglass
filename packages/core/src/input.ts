/*!
 * The behaviour of Liquid Glass UI's GlassInput (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-input.tsx), on the native field. MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen;
 * full notice in glass-shader.ts.
 */

import type { GlassOptics } from './card.ts'
import { createGlass, type Glass } from './glass.ts'
import { DEFAULTS, OPTICS, SHAKE, type InputSize } from './input-look.ts'
import { watchProperty } from './switch-input.ts'
import type { GlassTier } from './tier.ts'
import type { BackdropSource } from './webgl.ts'

export type { InputSize } from './input-look.ts'

export type GlassInputOptions = {
  /** 32, 40 or 48 px tall. Default `md`. */
  size?: InputSize | undefined
  /** The image or canvas under the field, drawn through: the glass (webgl2 tier) is made from it. Without one the field stays on the css tier. */
  backdrop?: BackdropSource | undefined
  /** Upload and redraw the backdrop on every frame, for a canvas that changes. Default false. */
  live?: boolean | undefined
  /** The highest tier to use. Default webgl2 (with a backdrop), else css. */
  tier?: GlassTier | undefined
  /** How much tint covers the backdrop (0 to 1). Default 0.74, as Search's. */
  tint?: number | undefined
  /** How much the backdrop is frosted, in px like CSS `blur()`. Default 3.5, as Search's. */
  blur?: number | undefined
  /** Fine-tuning of the glass, merged over the field's own: the field glass's lines, saturation, light and shadow (see GlassOptics). */
  optics?: GlassOptics | undefined
  /** Shake from side to side when the value fails its check (a submit, or `aria-invalid` coming on). Default true. */
  shake?: boolean | undefined
}

export type GlassInput = {
  /** The tier drawing this field's glass right now. It changes when a preference changes. */
  readonly tier: GlassTier
  /** The native field inside. */
  readonly input: HTMLInputElement
  /** Empties the field as the clear button does: the `input` event says so, and the caret goes back to it. */
  clear(): void
  /** Takes the glass and the listeners off, and leaves the element as it was. Safe to call twice. */
  destroy(): void
}

const inputs = new WeakMap<HTMLElement, GlassInput>()

/**
 * Makes a text field of glass of `element`, which holds an `<input>`: its text, its `name`, its
 * `type`, its `required` and the rest stay the browser's, and so do focus, forms and the
 * accessibility tree. Anything else inside is laid out beside the text: `data-glass-start` and
 * `data-glass-end` (an icon, `https://`, `.com`: pressing them focuses the field) and a button
 * marked `data-glass-clear`, which empties the field and is out of the way while it is empty,
 * disabled or read-only. The look before the glass draws, and where it cannot, is glass.css's
 * (`data-glass-input`). One per element: calling it again returns the field the element has.
 */
export function createInput(element: HTMLElement, options: GlassInputOptions = {}): GlassInput {
  const existing = inputs.get(element)
  if (existing !== undefined) return existing
  const input = element.querySelector('input')
  if (input === null) throw new Error('createInput: the element holds no <input>')
  const view = new InputView(element, input, options)
  inputs.set(element, view)
  return view
}

/** Sets the value as the user's typing would, past a framework's own record of it (React's), so the `input` event is heard as a change. */
function setValue(input: HTMLInputElement, value: string): void {
  // Called with the input as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const write = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  if (write === undefined) input.value = value
  else Reflect.apply(write, input, [value])
}

const reduced = (win: Window): boolean => win.matchMedia('(prefers-reduced-motion: reduce)').matches

class InputView implements GlassInput {
  readonly input: HTMLInputElement
  readonly #element: HTMLElement
  readonly #glass: Glass
  readonly #clear: HTMLElement | null
  readonly #restore: () => void
  readonly #offs: (() => void)[]
  #destroyed = false

  constructor(element: HTMLElement, input: HTMLInputElement, options: GlassInputOptions) {
    this.#element = element
    this.input = input
    this.#clear = element.querySelector<HTMLElement>('[data-glass-clear]')
    this.#restore = remember(element, options.size ?? 'md', this.#clear)
    this.#glass = createGlass(element, {
      kind: 'field',
      ...(options.backdrop === undefined ? {} : { backdrop: options.backdrop }),
      ...(options.live === undefined ? {} : { live: options.live }),
      ...(options.tier === undefined ? {} : { tier: options.tier }),
      tint: options.tint ?? DEFAULTS.tint,
      blur: options.blur ?? DEFAULTS.blur,
      optics: { ...OPTICS, ...options.optics },
    })
    this.#offs = [
      watchProperty(input, 'value', ['input', 'change'], this.#sync),
      this.#watchState(),
      this.#watchPress(),
      ...(options.shake === false ? [] : [this.#watchShake()]),
    ]
    this.#sync()
  }

  get tier(): GlassTier {
    return this.#glass.tier
  }

  clear(): void {
    if (this.input.matches(':disabled') || this.input.readOnly || this.input.value === '') return
    setValue(this.input, '')
    this.input.dispatchEvent(new Event('input', { bubbles: true }))
    this.input.focus()
    this.#sync()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    inputs.delete(this.#element)
    for (const off of this.#offs.toReversed()) off()
    this.#glass.destroy()
    this.#restore()
  }

  /** Whether there is text, and so whether the clear button is out: `data-filled` on the field, the button's name and its place in the tab order. */
  readonly #sync = (): void => {
    const { input } = this
    const filled = input.value !== ''
    if (filled) this.#element.dataset['filled'] = ''
    else delete this.#element.dataset['filled']
    const clear = this.#clear
    if (clear === null) return
    const out = filled && !input.matches(':disabled') && !input.readOnly
    clear.toggleAttribute('aria-hidden', !out)
    if (out) clear.removeAttribute('tabindex')
    else clear.tabIndex = -1
  }

  /** The field's own state: disabled (its own, or a fieldset's around it) and read-only change the clear button too. */
  #watchState(): () => void {
    const watch = new MutationObserver(this.#sync)
    watch.observe(this.input, { attributes: true, attributeFilter: ['disabled', 'readonly'] })
    for (let set = this.input.closest('fieldset'); set !== null; set = set.parentElement?.closest('fieldset') ?? null)
      watch.observe(set, { attributes: true, attributeFilter: ['disabled'] })
    const clear = this.#clear
    const press = (): void => {
      this.clear()
    }
    clear?.addEventListener('click', press)
    return () => {
      watch.disconnect()
      clear?.removeEventListener('click', press)
    }
  }

  /** Pressing the glass beside the text (an icon, `https://`) focuses the field, as a label does. */
  #watchPress(): () => void {
    const press = (event: MouseEvent): void => {
      const { target } = event
      if (event.button !== 0 || !(target instanceof Element) || this.input.matches(':disabled')) return
      if (target === this.input || target.closest('button, a, input, select, textarea') !== null) return
      event.preventDefault()
      this.input.focus()
    }
    this.#element.addEventListener('mousedown', press)
    return () => {
      this.#element.removeEventListener('mousedown', press)
    }
  }

  /**
   * A value that fails its check shakes the field (SHAKE): on a submit (the input's `invalid`, also
   * when it comes again for the same value) and when it is marked invalid (`aria-invalid` coming
   * on). The two come together on a first submit: the second is let go if the shake has only
   * just begun. What shakes is the nearest `data-glass-shake` around the field (its label and its
   * message with it), else the field.
   */
  #watchShake(): () => void {
    const { input } = this
    const win = this.#element.ownerDocument.defaultView
    const target = this.#element.closest<HTMLElement>('[data-glass-shake]') ?? this.#element
    if (win === null) return () => {}
    let running: Animation | undefined
    const play = (): void => {
      if (reduced(win)) return
      if (running?.playState === 'running' && Number(running.currentTime ?? 0) < 60) return
      running?.cancel()
      running = target.animate(
        SHAKE.x.map((x) => ({ transform: `translateX(${x}px)`, easing: SHAKE.ease })),
        { duration: SHAKE.ms },
      )
      // On the frame it was asked for, as motion's does, not the next one. (A page with nothing
      // moving has a timeline that has stood still since its last frame: no more than one frame back.)
      const time = target.ownerDocument.timeline.currentTime
      if (time !== null) running.startTime = Math.max(Number(time), win.performance.now() - 16)
    }
    let was = input.getAttribute('aria-invalid') === 'true'
    const watch = new MutationObserver(() => {
      const invalid = input.getAttribute('aria-invalid') === 'true'
      if (invalid && !was) play()
      was = invalid
    })
    watch.observe(input, { attributes: true, attributeFilter: ['aria-invalid'] })
    input.addEventListener('invalid', play)
    return () => {
      watch.disconnect()
      input.removeEventListener('invalid', play)
      running?.cancel()
    }
  }
}

/** Marks the element as a field of this size, and returns what puts it back as it was, its clear button too. */
function remember(element: HTMLElement, size: InputSize, clear: HTMLElement | null): () => void {
  const { dataset } = element
  const had = { field: Object.hasOwn(dataset, 'glassInput'), size: dataset['glassSize'] }
  const button = { hidden: clear?.getAttribute('aria-hidden') ?? null, tab: clear?.getAttribute('tabindex') ?? null }
  dataset['glassInput'] = ''
  dataset['glassSize'] = size
  return () => {
    if (!had.field) delete dataset['glassInput']
    if (had.size === undefined) delete dataset['glassSize']
    else dataset['glassSize'] = had.size
    delete dataset['filled']
    putBack(clear, 'aria-hidden', button.hidden)
    putBack(clear, 'tabindex', button.tab)
  }
}

function putBack(element: HTMLElement | null, name: string, value: string | null): void {
  if (value === null) element?.removeAttribute(name)
  else element?.setAttribute(name, value)
}

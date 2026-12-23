import {
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  computed,
  Directive,
  input,
  signal,
  TemplateRef,
  type ElementRef,
  type Signal,
} from '@angular/core'
import type { ControlValueAccessor } from '@angular/forms'

import type { NativeAttributes } from './attributes.ts'
import { optionalNumber } from './glass-on-host.ts'

/** What stands where React takes a node: a text, or a template (`<ng-template #icon>`). */
export type GlassContent = string | TemplateRef<unknown>

/** The template of a content, or null for a text. */
export const templateOf = (content: GlassContent | null | undefined): TemplateRef<unknown> | null =>
  content instanceof TemplateRef ? content : null

let ids = 0
/** An id of the page's own. */
export const uniqueId = (name: string): string => `glass-${name}-${++ids}`

/** Writes `value` into the input, and into its `value` attribute (what a form reset goes back to), as React does for a controlled input. */
export function writeValue(node: HTMLInputElement, value: string): void {
  // A number still being typed ("1.") is left as it is written while it means the same.
  const typing = node.type === 'number' && node.ownerDocument.activeElement === node
  if (typing && node.value !== '' && Number(node.value) === Number(value)) return
  if (node.value !== value) node.value = value
  if (!typing && node.getAttribute('value') !== value) node.setAttribute('value', value)
}

/**
 * The text an input starts with comes as an attribute, which leaves the caret before it: written once, it is after it,
 * as in any other input. Call it in an injection context.
 */
export function caretAfter(native: () => ElementRef<HTMLInputElement>): void {
  afterNextRender(() => {
    const node = native().nativeElement
    if (node.selectionStart === null || node.ownerDocument.activeElement === node) return
    const { value } = node
    node.value = ''
    node.value = value
  })
}

/**
 * What the components around a native input share. The element they are put on is the outside (its class, style and
 * listeners stay there); the attributes named here are the input's, so they are taken off the outside again. The
 * value is the owner's (an input that is given), a form's (`ControlValueAccessor`) or the native input's own.
 */
@Directive({
  host: {
    '[attr.id]': 'null',
    '[attr.name]': 'null',
    '[attr.disabled]': 'null',
    '[attr.required]': 'null',
    '[attr.title]': 'null',
    '[attr.tabindex]': 'null',
    '[attr.aria-label]': 'null',
    '[attr.aria-labelledby]': 'null',
    '[attr.aria-describedby]': 'null',
    '[attr.aria-invalid]': 'null',
    '[attr.value]': 'null',
    '[attr.size]': 'null',
    '[attr.color]': 'null',
    '[attr.tier]': 'null',
  },
})
export abstract class NativeField<T extends boolean | number | string> implements ControlValueAccessor {
  /** The input's id, for a `<label for>`. */
  readonly id = input<string>()
  /** The name a form submits it under. */
  readonly name = input<string>()
  readonly disabled = input(false, { transform: booleanAttribute })
  readonly required = input(false, { transform: booleanAttribute })
  readonly title = input<string>()
  readonly tabindex = input(undefined, { transform: optionalNumber })
  readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' })
  readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' })
  readonly ariaDescribedby = input<string | undefined>(undefined, { alias: 'aria-describedby' })
  readonly ariaInvalid = input<boolean | 'true' | 'false' | 'grammar' | 'spelling' | undefined>(undefined, {
    alias: 'aria-invalid',
  })
  /** Any other attribute of the input, by name. */
  readonly inputAttributes = input<NativeAttributes>({})

  /** The native input inside. */
  abstract readonly nativeInput: Signal<ElementRef<HTMLInputElement>>

  /** What a form wrote, once one has. */
  protected readonly written = signal<{ readonly value: T } | null>(null)
  protected readonly common = computed<NativeAttributes>(() => ({
    id: this.id(),
    name: this.name(),
    disabled: this.disabled() || this.#off(),
    required: this.required(),
    title: this.title(),
    tabindex: this.tabindex(),
    'aria-label': this.ariaLabel(),
    'aria-labelledby': this.ariaLabelledby(),
    'aria-describedby': this.ariaDescribedby(),
    'aria-invalid': this.ariaInvalid(),
  }))
  protected touched: () => void = () => {}
  readonly #off = signal(false)
  readonly #asked = signal(0)
  #tell: (value: T) => void = () => {}

  constructor() {
    // Written after every change of it and after every change the user makes: one the owner does not take is put back.
    afterRenderEffect(() => {
      this.#asked()
      const value = this.kept()
      const node = this.nativeInput().nativeElement
      if (typeof value === 'boolean') {
        if (node.checked !== value) node.checked = value
      } else if (value !== undefined) writeValue(node, Number.isNaN(value) ? '' : String(value))
      this.settled()
    })
  }

  writeValue(value: unknown): void {
    this.written.set({ value: this.read(value) })
  }

  registerOnChange(tell: (value: T) => void): void {
    this.#tell = tell
  }

  registerOnTouched(touched: () => void): void {
    this.touched = touched
  }

  setDisabledState(off: boolean): void {
    this.#off.set(off)
  }

  /** The user changed it: a form hears it, and once the owner has answered the input is what the owner says. */
  protected accept(value: T): void {
    if (this.written() !== null) this.written.set({ value })
    this.#tell(value)
    this.#asked.update((n) => n + 1)
  }

  /** Runs after the input was written; what it reads is followed. */
  protected settled(): void {}

  /** What the input is kept at: the owner's value, else what a form wrote; undefined for an input of its own. */
  protected abstract kept(): T | undefined

  /** What a form's value means here. */
  protected abstract read(value: unknown): T
}

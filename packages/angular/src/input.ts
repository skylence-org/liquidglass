import { NgTemplateOutlet } from '@angular/common'
import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  forwardRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import { createInput, type GlassInputOptions, type GlassOptics, type InputSize } from '@skylence-ai/liquidglass'

import { AttributesDirective } from './attributes.ts'
import { NativeField, templateOf, type GlassContent } from './field.ts'
import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { made, once, same } from './made.ts'

/**
 * A text field made of glass, after Liquid Glass UI's GlassInput: put it on a `<div>`, which becomes
 * the pill of glass around a real `<input>`, so typing, focus, forms (`name`, `type`, `required`),
 * autofill and the accessibility tree are the browser's. Use it controlled (`[(value)]`), with
 * Angular's forms (`ngModel`, `formControl`) or not (`defaultValue`). The glass frosts and bends
 * what lies behind it (a `backdrop`) and leans its light to the pointer; a failed check shakes it.
 * Its look before the glass draws, and where it cannot, comes from `glass.css`
 * (`data-glass-input`). Class (its width, 18rem by default), style and listeners stay on the
 * `<div>`; `id`, `name`, `type`, `placeholder`, `aria-label` and the like go to the input.
 */
@Component({
  selector: 'div[lgGlassInput]',
  imports: [AttributesDirective, NgTemplateOutlet],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GlassInput), multi: true }],
  host: {
    'data-glass-input': '',
    '[attr.data-glass-size]': 'size()',
    '[attr.data-filled]': "clearable() && filled() ? '' : null",
    '[attr.type]': 'null',
    '[attr.placeholder]': 'null',
    '[attr.autocomplete]': 'null',
    '[attr.inputmode]': 'null',
    '[attr.readonly]': 'null',
    '[attr.start]': 'null',
    '[attr.end]': 'null',
  },
  template: `
    <ng-template #plain let-text>{{ text }}</ng-template>
    @if (start(); as content) {
      <span data-glass-start=""
        ><ng-container
          [ngTemplateOutlet]="templateOf(content) ?? plain"
          [ngTemplateOutletContext]="{ $implicit: content }"
      /></span>
    }
    <input #native type="text" [lgAttributes]="attributes()" (input)="changed()" (blur)="touched()" />
    @if (end(); as content) {
      <span data-glass-end=""
        ><ng-container
          [ngTemplateOutlet]="templateOf(content) ?? plain"
          [ngTemplateOutletContext]="{ $implicit: content }"
      /></span>
    }
    @if (clearable()) {
      <button
        type="button"
        data-glass-clear=""
        data-glass-drop=""
        [attr.aria-label]="clearLabel()"
        [attr.aria-hidden]="filled() ? null : 'true'"
        [attr.tabindex]="filled() ? null : -1"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.25"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M7 7l10 10M17 7 7 17" />
        </svg>
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassInput extends NativeField<string> {
  /** The text, for a field its owner keeps (`[(value)]`). */
  readonly value = input<string | number>()
  /** The text it starts with, for a field of its own. */
  readonly defaultValue = input<string | number>()
  /** The new text, as the user edits it. */
  readonly valueChange = output<string>()
  /** The input's type. Default `text`. */
  readonly type = input('text')
  readonly placeholder = input<string>()
  readonly autocomplete = input<string>()
  readonly inputmode = input<string>()
  readonly readonly = input(false, { transform: booleanAttribute })
  /** 32, 40 or 48 px tall: `sm`, `md` (the default) or `lg`. */
  readonly size = input<InputSize>('md')
  /** Something before the text: an icon, `https://`. Pressing it focuses the field. */
  readonly start = input<GlassContent>()
  /** Something after the text: an icon, `.com`. */
  readonly end = input<GlassContent>()
  /** A button that empties the field while it has text. Default true. */
  readonly clearable = input(true, { transform: booleanAttribute })
  /** The clear button's accessible name. Default `Clear`: say it in your page's language. */
  readonly clearLabel = input('Clear')
  /** Shake from side to side when the value fails its check (a submit, or `aria-invalid` coming on). Default true. */
  readonly shake = input(undefined, { transform: optionalBoolean })
  /** How much tint covers the backdrop (0 to 1). Default 0.74. */
  readonly tint = input(undefined, { transform: optionalNumber })
  /** How much the backdrop is frosted, in px like CSS `blur()`. Default 3.5. */
  readonly blur = input(undefined, { transform: optionalNumber })
  /** Upload and redraw the backdrop on every frame, for a canvas that changes behind the field. Default false. */
  readonly live = input(undefined, { transform: optionalBoolean })
  /** Fine-tuning of the glass, merged over the field's own. */
  readonly optics = input<GlassOptics>()
  /** The image or canvas under the field, or an `ElementRef` to it: the glass draws itself from it (the webgl2 tier). */
  readonly backdrop = input<GlassBackdrop>()
  /** The highest tier to use. */
  readonly tier = input<GlassInputOptions['tier']>()
  /** The input's own class. `class` is the field's. */
  readonly inputClass = input<string>()

  readonly nativeInput = viewChild.required<ElementRef<HTMLInputElement>>('native')

  protected readonly templateOf = templateOf
  readonly #start = once(() => this.kept() ?? this.defaultValue())
  protected readonly attributes = computed(
    () => ({
      type: this.type(),
      ...this.common(),
      class: this.inputClass(),
      placeholder: this.placeholder(),
      autocomplete: this.autocomplete(),
      inputmode: this.inputmode(),
      readonly: this.readonly(),
      ...this.inputAttributes(),
      // What it starts with, and what a form reset goes back to.
      value: this.#start(),
    }),
    { equal: same },
  )
  /** The clear button is out from the first paint when there is text to start with. */
  protected readonly filled = computed(() => String(this.kept() ?? this.defaultValue() ?? '') !== '')

  constructor() {
    super()
    const field = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    made(
      () => field,
      () => ({
        size: this.size(),
        backdrop: sourceOf(this.backdrop()),
        live: this.live(),
        tier: this.tier(),
        tint: this.tint(),
        blur: this.blur(),
        shake: this.shake(),
        optics: this.optics(),
        // It says nothing to createInput: a field whose clear button comes back is made again, to find it.
        clearable: this.clearable(),
      }),
      createInput,
    )
    // The text it starts with came as an attribute, which leaves the caret before it: written once, it is after it, as
    // in any other input.
    afterNextRender(() => {
      const node = this.nativeInput().nativeElement
      if (node.selectionStart === null || node.ownerDocument.activeElement === node) return
      const { value } = node
      node.value = ''
      node.value = value
    })
  }

  protected changed(): void {
    const { value } = this.nativeInput().nativeElement
    this.accept(value)
    this.valueChange.emit(value)
  }

  protected kept(): string | undefined {
    const value = this.value() ?? this.written()?.value
    return value === undefined ? undefined : String(value)
  }

  protected read(value: unknown): string {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
  }
}

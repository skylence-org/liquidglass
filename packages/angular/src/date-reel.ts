import { afterRenderEffect, booleanAttribute, Directive, forwardRef, input, output } from '@angular/core'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import { createDateReel, type GlassDateReelOptions } from '@skylence-ai/liquidglass'

import { FormValue } from './form-value.ts'
import { optionalBoolean } from './glass-on-host.ts'
import { hostElement, made } from './made.ts'

/**
 * Date and time reels that turn through one band, after Liquid Glass UI's GlassDateReel: put it on a `<div>`. Not glass:
 * a flat band, no canvas, so it is the same with WebGL2 off. Every reel has a number input over it (a spinbutton: arrow
 * keys, Page Up and Down, Home and End, typing, the form, and the screen reader are the browser's), the group takes
 * `aria-label` or `aria-labelledby`. Use it controlled (`[(value)]`), with Angular's forms (`ngModel`,
 * `formControl`) or not (`defaultValue`). The reels are made in the browser, after hydration, so the server's markup
 * is the same whatever the date and language.
 */
@Directive({
  selector: 'div[lgGlassDateReel]',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GlassDateReel), multi: true }],
  host: {
    role: 'group',
    'data-glass-date-reel': '',
    '[attr.mode]': 'null',
    '[attr.value]': 'null',
    '[attr.min]': 'null',
    '[attr.max]': 'null',
    '[attr.locale]': 'null',
    '[attr.intro]': 'null',
    '[attr.disabled]': 'null',
    '[attr.name]': 'null',
    '[attr.form]': 'null',
    '(focusout)': 'left($event)',
  },
})
export class GlassDateReel extends FormValue<string | null> {
  /** Which reels: date and time (default), the date alone, or the time alone. */
  readonly mode = input<GlassDateReelOptions['mode']>()
  /** The value as an ISO string ("2026-12-10T09:00", "2026-12-10" or "09:00"), for a picker its owner keeps (`[(value)]`). */
  readonly value = input<string | null>()
  /** The value it starts with, for one of its own. Left out, the reels start at now and there is no value until one is turned. */
  readonly defaultValue = input<string | null>()
  /** The new value, once a reel has come to rest on another entry, and at once on a change from the keyboard. */
  readonly valueChange = output<string>()
  /** The earliest value (ISO). Also where the year reel begins (default: 100 years back). */
  readonly min = input<string>()
  /** The latest value (ISO). Also where the year reel ends (default: 20 years ahead). */
  readonly max = input<string>()
  /** A 12 or 24 hour clock. Default: the locale's. */
  readonly hourCycle = input<GlassDateReelOptions['hourCycle']>()
  /** The language of the month names, AM/PM and the order of the reels. Default: the page's. */
  readonly locale = input<string>()
  /** Minutes between two entries of the minute reel: 1 (default), 5, 10, 15 or 30. */
  readonly minuteStep = input<GlassDateReelOptions['minuteStep']>()
  /** The reels turn in, one after another, the first time half of the picker is seen. Default true. */
  readonly intro = input(undefined, { transform: optionalBoolean })
  readonly disabled = input(false, { transform: booleanAttribute })
  readonly readOnly = input(false, { transform: booleanAttribute })
  /** Submits the ISO value under this name, through a hidden input. */
  readonly name = input<string>()
  /** The form that hidden input belongs to. */
  readonly form = input<string>()

  constructor() {
    super()
    // What the reels showed when they were taken down to be made again.
    let shown: string | null = null
    const reel = made(
      hostElement(),
      () => ({
        mode: this.mode(),
        min: this.min(),
        max: this.max(),
        hourCycle: this.hourCycle(),
        locale: this.locale(),
        minuteStep: this.minuteStep(),
        intro: this.intro(),
        disabled: this.disabled() || this.off(),
        readOnly: this.readOnly(),
        name: this.name(),
        form: this.form(),
      }),
      (node, options) => {
        const kept = this.kept()
        const it = createDateReel(node, {
          ...options,
          value: kept === undefined ? (shown ?? this.defaultValue()) : kept,
          onValueChange: (next) => {
            this.accept(next)
            this.valueChange.emit(next)
          },
        })
        return {
          turn: (value: string | null) => {
            if (it.value !== value) it.setValue(value)
          },
          destroy: () => {
            shown = it.value
            it.destroy()
          },
        }
      },
    )
    // A value from outside turns the reels to it, and one the owner does not take is put back.
    afterRenderEffect(() => {
      this.asked()
      const value = this.kept()
      if (value !== undefined) reel()?.turn(value)
    })
  }

  protected left({ currentTarget: root, relatedTarget: to }: FocusEvent): void {
    if (!(root instanceof Node && to instanceof Node && root.contains(to))) this.touched()
  }

  /** The owner's value, else what a form wrote; undefined for a picker of its own (null is no value yet). */
  protected kept(): string | null | undefined {
    const value = this.value()
    return value === undefined ? this.written()?.value : value
  }

  protected read(value: unknown): string | null {
    return typeof value === 'string' && value !== '' ? value : null
  }
}

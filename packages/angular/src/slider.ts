import { NgTemplateOutlet } from '@angular/common'
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  forwardRef,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import { createCounter, createSlider, type GlassSliderOptions, type SliderSize } from '@skylence-ai/liquidglass'

import { AttributesDirective } from './attributes.ts'
import { NativeField, templateOf, uniqueId, type GlassContent } from './field.ts'
import { optionalNumber } from './glass-on-host.ts'
import { made, once, same } from './made.ts'

/**
 * A slider made of glass, after Liquid Glass UI's RangeSlider: put it on a `<div>`, which holds a
 * real `<input type="range">` inside its track, so focus, the keys, labels, forms (`name`), `min`,
 * `max`, `step` and the accessibility tree are the browser's. Use it controlled (`[(value)]`), with
 * Angular's forms (`ngModel`, `formControl`) or not (`defaultValue`). With `label` or `showValue`,
 * their row above the track: the label, and the value on rolling drums. The track is drawn by the
 * glass once it can (WebGL2); before that, and where it cannot, by `glass.css`
 * (`data-glass-slider`). Class, style and listeners stay on the `<div>`; `id`, `name`,
 * `aria-label` and the like go to the input.
 */
@Component({
  selector: 'div[lgGlassSlider]',
  imports: [AttributesDirective, NgTemplateOutlet],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GlassSlider), multi: true }],
  host: {
    'data-glass-slider-field': '',
    '[attr.label]': 'null',
    '[attr.min]': 'null',
    '[attr.max]': 'null',
    '[attr.step]': 'null',
  },
  template: `
    <ng-template #plain let-text>{{ text }}</ng-template>
    @if (label() !== undefined || showValue()) {
      <div data-glass-slider-head="">
        @if (label() !== undefined) {
          <label [attr.for]="inputId()"
            ><ng-container
              [ngTemplateOutlet]="templateOf(label()) ?? plain"
              [ngTemplateOutletContext]="{ $implicit: label() }"
          /></label>
        }
        @if (showValue()) {
          <span #counter data-glass-slider-value="" aria-hidden="true">{{ first() }}</span>
        }
      </div>
    }
    <span #track data-glass-slider="" [attr.data-glass-size]="size()" [style.--glass-slider-color]="color()"
      ><input #native type="range" [lgAttributes]="attributes()" (input)="changed()" (blur)="touched()"
    /></span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassSlider extends NativeField<number> {
  /** The value, for one its owner keeps (`[(value)]`). */
  readonly value = input(undefined, { transform: optionalNumber })
  /** The value it starts at, for one of its own. */
  readonly defaultValue = input(undefined, { transform: optionalNumber })
  /** The new value, as the user moves it. */
  readonly valueChange = output<number>()
  /** The lowest value. The browser reads 0 where it is not set. */
  readonly min = input(undefined, { transform: optionalNumber })
  /** The highest value. The browser reads 100 where it is not set. */
  readonly max = input(undefined, { transform: optionalNumber })
  /** The step between two values, or `any`. */
  readonly step = input<number | string>()
  /** A label above the track, for the input. */
  readonly label = input<GlassContent>()
  /** Shows the value above the track, its digits rolling to each new one (their GlassCounter). */
  readonly showValue = input(false, { transform: booleanAttribute })
  /** The track's height: `sm` 8, `md` 12 (the default), `lg` 18 or `xl` 26 px. */
  readonly size = input<SliderSize>('md')
  /** The filled part of the track: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  readonly color = input<string>()
  /** At rest: 1 (the default) a flat white pill, 0 clear glass. Held, it is always clear glass. */
  readonly restFrost = input(undefined, { transform: optionalNumber })
  /** The held lens's size: 1 (the default) is the full lens, down to 0.57, no taller than the thumb at rest. Its optics shrink with it. */
  readonly lensScale = input(undefined, { transform: optionalNumber })
  /** How far the held lens's edge reads into it, in units of 1/32 of the track's height. Default 37. */
  readonly refraction = input(undefined, { transform: optionalNumber })
  /** How fast the press arrives, in rad/s (a larger number is quicker). Default 16. */
  readonly pressSpeed = input(undefined, { transform: optionalNumber })
  /** How much the press overshoots before it settles, 0 (none) to 1. Default 0.4. */
  readonly pressBounce = input(undefined, { transform: optionalNumber })
  /** The highest tier to use. */
  readonly tier = input<GlassSliderOptions['tier']>()

  readonly nativeInput = viewChild.required<ElementRef<HTMLInputElement>>('native')

  protected readonly templateOf = templateOf
  readonly #own = uniqueId('slider')
  protected readonly inputId = computed(() => this.id() ?? this.#own)
  readonly #start = once(() => {
    const value = this.kept() ?? this.defaultValue()
    return Number.isNaN(value) ? undefined : value
  })
  /** The number as text, there before any script. The drums take its place, and Angular never writes there again. */
  protected readonly first = once(() => String(this.#start() ?? ''))
  protected readonly attributes = computed(
    () => ({
      ...this.common(),
      id: this.inputId(),
      min: this.min(),
      max: this.max(),
      step: this.step(),
      ...this.inputAttributes(),
      // What it starts at, and what a form reset goes back to. Last: the range it lies in comes first.
      value: this.#start(),
    }),
    { equal: same },
  )
  protected readonly track = viewChild.required<ElementRef<HTMLElement>>('track')
  protected readonly counter = viewChild<ElementRef<HTMLElement>>('counter')
  readonly #drums = made(
    () => this.counter()?.nativeElement,
    () => ({ follow: true }),
    createCounter,
  )

  constructor() {
    super()
    made(
      () => this.track().nativeElement,
      () => ({
        size: this.size(),
        color: this.color(),
        restFrost: this.restFrost(),
        lensScale: this.lensScale(),
        refraction: this.refraction(),
        pressSpeed: this.pressSpeed(),
        pressBounce: this.pressBounce(),
        tier: this.tier(),
      }),
      createSlider,
    )
  }

  protected changed(): void {
    const value = this.nativeInput().nativeElement.valueAsNumber
    untracked(() => {
      this.#show()
    })
    this.accept(value)
    this.valueChange.emit(value)
  }

  protected override settled(): void {
    // Another range moves the value too.
    this.attributes()
    this.#show()
  }

  /** What the input shows, on the drums. */
  #show(): void {
    const node = this.nativeInput().nativeElement
    this.#drums()?.set(node.value, node.valueAsNumber)
  }

  protected kept(): number | undefined {
    return this.value() ?? this.written()?.value
  }

  protected read(value: unknown): number {
    // Nothing in the form is the slider's own middle, as in a range input.
    return typeof value === 'number' ? value : Number.NaN
  }
}

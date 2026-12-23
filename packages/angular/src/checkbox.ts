import { ChangeDetectionStrategy, Component, ElementRef, forwardRef, inject, input, viewChild } from '@angular/core'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import {
  createCheckbox,
  type CheckboxShape,
  type CheckboxSize,
  type GlassCheckboxOptions,
} from '@skylence-ai/liquidglass'

import { AttributesDirective } from './attributes.ts'
import { optionalNumber } from './glass-on-host.ts'
import { made } from './made.ts'
import { Toggle } from './toggle.ts'

/**
 * A checkbox made of glass, after Liquid Glass UI's Checkbox: put it on a `<span>`, which becomes
 * the box around a real `<input type="checkbox">` that covers it, so focus, Space, labels (`id` and
 * a `<label for>`, or a label around it), forms (`name`, `value`) and the accessibility tree are the
 * browser's. Use it controlled (`[(checked)]`), with Angular's forms (`ngModel`, `formControl`) or
 * not (`defaultChecked`). The box is drawn by the glass once it can (WebGL2); before that, and where
 * it cannot, by `glass.css` (`data-glass-checkbox`). Class, style and listeners stay on the box;
 * `id`, `name`, `aria-label` and the like go to the input.
 */
@Component({
  selector: 'span[lgGlassCheckbox]',
  imports: [AttributesDirective],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GlassCheckbox), multi: true }],
  host: {
    'data-glass-checkbox': '',
    '[attr.data-glass-size]': 'size()',
    '[attr.data-glass-shape]': 'shape()',
    '[attr.shape]': 'null',
    // The css tier draws the box in the colour the glass does, from the first paint.
    '[style.--glass-checkbox-color]': 'color()',
  },
  template: '<input #native type="checkbox" [lgAttributes]="attributes()" (change)="changed()" (blur)="touched()" />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassCheckbox extends Toggle {
  /** The box's side: `sm` 18, `md` 22 (the default) or `lg` 28 px. */
  readonly size = input<CheckboxSize>('md')
  /** `rounded` (the default) or `circle`. */
  readonly shape = input<CheckboxShape>('rounded')
  /** The box's colour while checked: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  readonly color = input<string>()
  /** How much the cap swells under a press, as a share of its size at rest. Default 1.18. */
  readonly swell = input(undefined, { transform: optionalNumber })
  /** How fast the press arrives, in rad/s (a larger number is quicker), as on the slider. Default 16. */
  readonly pressSpeed = input(undefined, { transform: optionalNumber })
  /** How much the press overshoots before it settles, 0 (none) to 1, as on the slider. Default 0.4. */
  readonly pressBounce = input(undefined, { transform: optionalNumber })
  /** The highest tier to use. */
  readonly tier = input<GlassCheckboxOptions['tier']>()

  readonly nativeInput = viewChild.required<ElementRef<HTMLInputElement>>('native')

  constructor() {
    super()
    const box = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    made(
      () => box,
      () => ({
        size: this.size(),
        shape: this.shape(),
        color: this.color(),
        swell: this.swell(),
        pressSpeed: this.pressSpeed(),
        pressBounce: this.pressBounce(),
        tier: this.tier(),
      }),
      createCheckbox,
    )
  }
}

import { ChangeDetectionStrategy, Component, ElementRef, forwardRef, inject, input, viewChild } from '@angular/core'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import { createSwitch, type GlassSwitchOptions, type SwitchSize } from '@skylence-ai/liquidglass'

import { AttributesDirective } from './attributes.ts'
import { optionalNumber } from './glass-on-host.ts'
import { made } from './made.ts'
import { Toggle } from './toggle.ts'

/**
 * A switch made of glass, after Liquid Glass UI's Switch: put it on a `<span>`, which becomes the
 * track around a real `<input type="checkbox" role="switch">`, so focus, Space, labels (`id` and a
 * `<label for>`, or a label around it), forms (`name`, `value`) and the accessibility tree are the
 * browser's. Use it controlled (`[(checked)]`), with Angular's forms (`ngModel`, `formControl`) or
 * not (`defaultChecked`). The track is drawn by the glass once it can (WebGL2); before that, and
 * where it cannot, by `glass.css` (`data-glass-switch`). Class, style and listeners stay on the
 * track; `id`, `name`, `aria-label` and the like go to the input.
 */
@Component({
  selector: 'span[lgGlassSwitch]',
  imports: [AttributesDirective],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => GlassSwitch), multi: true }],
  host: {
    'data-glass-switch': '',
    '[attr.data-glass-size]': 'size()',
    // The css tier draws the track in the colour the glass does, from the first paint.
    '[style.--glass-switch-color]': 'color()',
  },
  template:
    '<input #native type="checkbox" role="switch" [lgAttributes]="attributes()" (change)="changed()" (blur)="touched()" />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassSwitch extends Toggle {
  /** The track's height: `sm` 22, `md` 28 (the default) or `lg` 36 px. */
  readonly size = input<SwitchSize>('md')
  /** The track's colour while on: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  readonly color = input<string>()
  /** The pressed lens's size, as a share of the resting knob's. Default 1.55. */
  readonly lensScale = input(undefined, { transform: optionalNumber })
  /** How far the pressed lens's edge reads into it, in units of 1/60 of the track's height. Default 26. */
  readonly refraction = input(undefined, { transform: optionalNumber })
  /** How much the knob bounces when it lands, 0 (none) to 0.9. Default 0.3. */
  readonly knobBounce = input(undefined, { transform: optionalNumber })
  /** How fast the press arrives, in rad/s (a larger number is quicker), as on the slider. Default 16. */
  readonly pressSpeed = input(undefined, { transform: optionalNumber })
  /** How much the press overshoots before it settles, 0 (none) to 1, as on the slider. Default 0.4. */
  readonly pressBounce = input(undefined, { transform: optionalNumber })
  /** The highest tier to use. */
  readonly tier = input<GlassSwitchOptions['tier']>()

  readonly nativeInput = viewChild.required<ElementRef<HTMLInputElement>>('native')

  constructor() {
    super()
    const track = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    made(
      () => track,
      () => ({
        size: this.size(),
        color: this.color(),
        lensScale: this.lensScale(),
        refraction: this.refraction(),
        knobBounce: this.knobBounce(),
        pressSpeed: this.pressSpeed(),
        pressBounce: this.pressBounce(),
        tier: this.tier(),
      }),
      createSwitch,
    )
  }
}

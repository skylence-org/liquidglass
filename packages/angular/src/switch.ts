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
  readonly lensScale = input(undefined, { transform: optionalNumber })
  readonly refraction = input(undefined, { transform: optionalNumber })
  readonly knobBounce = input(undefined, { transform: optionalNumber })
  readonly pressSpeed = input(undefined, { transform: optionalNumber })
  readonly pressBounce = input(undefined, { transform: optionalNumber })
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

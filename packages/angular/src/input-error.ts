import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core'
import { createInputError, type GlassInputErrorOptions } from '@skylence-ai/liquidglass'

import { optionalNumber } from './glass-on-host.ts'
import { made } from './made.ts'

/**
 * The message of a GlassInput that failed its check, as a pill under the field, after Liquid Glass
 * UI's GlassInputError. Put it on a `<div>` right after the GlassInput, in the same parent: it takes
 * no room (the pill floats over what is below, as a tooltip does), its text stays in the page for
 * screen readers (the input is described by it) while the value is wrong, and `match` says which
 * problem it is the message for: a validity flag (`valueMissing`, `typeMismatch`…), `true` for an
 * error of your own (`aria-invalid` on the input), or none for any. Write it in the page's language.
 */
@Component({
  selector: 'div[lgGlassInputError]',
  host: { 'data-glass-error': '', '[attr.match]': 'null' },
  template: '<span data-glass-error-text=""><ng-content /></span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassInputError {
  readonly match = input<GlassInputErrorOptions['match']>()
  /** How long the pill stays, in ms; `0` keeps it while the value is wrong. Default 2000. */
  readonly hideAfter = input(undefined, { transform: optionalNumber })
  /** `true` as a pill comes in and `false` as the last one starts to go. */
  readonly shownChange = output<boolean>()

  constructor() {
    const anchor = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    made(
      () => anchor,
      () => ({ match: this.match(), hideAfter: this.hideAfter() }),
      (node, options) =>
        createInputError(node, {
          ...options,
          onShownChange: (shown) => {
            this.shownChange.emit(shown)
          },
        }),
    )
  }
}

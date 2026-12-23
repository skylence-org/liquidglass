import { Directive, inject, input } from '@angular/core'

import { GlassPopover } from './popover.ts'
import { onPress } from './press.ts'

/** A button that closes the popover; your own `(click)` runs first (`preventDefault()` keeps it open). */
@Directive({
  selector: 'button[lgGlassPopoverClose]',
  host: {
    'data-glass-popover-close': '',
    // The glass package leaves this part to its owner.
    'data-glass-popover-hold': '',
    '[attr.data-variant]': 'variant()',
    '[attr.type]': 'type()',
    '[attr.variant]': 'null',
  },
})
export class GlassPopoverClose {
  /** `quiet`: a soft button in the popover's own tone. `solid`: the main action. */
  readonly variant = input<'quiet' | 'solid'>('quiet')
  /** The button's type. Default `button`. */
  readonly type = input<'button' | 'submit' | 'reset'>('button')

  constructor() {
    const popover = inject(GlassPopover)
    onPress(() => {
      popover.dismiss('close')
    })
  }
}

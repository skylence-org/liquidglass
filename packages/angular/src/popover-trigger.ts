import { Directive, inject } from '@angular/core'

import { GlassPopover } from './popover.ts'
import { PopupTrigger } from './popup-trigger.ts'

/** The button the popover lies against: put it beside `lgGlassButton`, or on a button of your own. */
@Directive({ selector: '[lgGlassPopoverTrigger]', host: { 'aria-haspopup': 'dialog' } })
export class GlassPopoverTrigger extends PopupTrigger {
  protected readonly popup = inject(GlassPopover)

  constructor() {
    super()
    this.stand()
  }
}

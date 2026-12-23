import { Directive, inject } from '@angular/core'

import { GlassMenu } from './menu.ts'
import { PopupTrigger } from './popup-trigger.ts'

/**
 * The button the menu lies against: put it beside `lgGlassButton`, or on a button of your own. The arrow keys open the
 * menu on an item.
 */
@Directive({
  selector: '[lgGlassMenuTrigger], [lgGlassDropdownMenuTrigger]',
  host: { 'aria-haspopup': 'menu' },
})
export class GlassMenuTrigger extends PopupTrigger {
  protected readonly popup = inject(GlassMenu)

  constructor() {
    super()
    this.stand()
  }
}

import { Directive } from '@angular/core'
import { createDropdownMenu } from '@skylence-ai/liquidglass'

import { MenuSurface } from './menu-surface.ts'

/**
 * The dropdown menu's list, centred on its button and 12 px clear of it (`over` on `lgGlassDropdownMenu` lies it over
 * the button instead). It holds `lgGlassDropdownMenuItem` and `lgGlassDropdownMenuSeparator`.
 */
@Directive({ selector: 'div[lgGlassDropdownMenuContent]', host: { 'data-glass-popup': 'dropdown-menu' } })
export class GlassDropdownMenuContent extends MenuSurface {
  constructor() {
    super()
    this.menu(createDropdownMenu, () => ({
      align: this.align() ?? 'center',
      sideOffset: this.sideOffset() ?? (this.popup.over() === undefined ? 12 : 0),
    }))
  }
}

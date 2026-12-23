import { Directive } from '@angular/core'
import { createMenu } from '@skylence-ai/liquidglass'

import { MenuSurface } from './menu-surface.ts'

/**
 * The menu itself: a list of items placed against its trigger, 11rem wide at least, never a scroll box itself (the glass
 * is drawn a little past its edge). It is rendered shut and shown by the browser (the top layer) when the menu opens.
 */
@Directive({ selector: 'div[lgGlassMenuContent]', host: { 'data-glass-popup': 'menu' } })
export class GlassMenuContent extends MenuSurface {
  constructor() {
    super()
    this.menu(createMenu)
  }
}

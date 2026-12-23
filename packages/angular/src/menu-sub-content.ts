import { Directive, inject } from '@angular/core'

import { GlassMenu } from './menu.ts'

/** The submenu: a card of the same glass beside its row. The glass package makes it a popup when its row opens it. */
@Directive({
  selector: 'div[lgGlassMenuSubContent]',
  host: {
    'data-glass-menu-sub-content': '',
    'data-glass-menu': '',
    tabindex: '-1',
    '[attr.data-glass-tempo]': 'menu.tempo()',
  },
})
export class GlassMenuSubContent {
  protected readonly menu = inject(GlassMenu)
}

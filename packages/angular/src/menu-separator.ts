import { Directive } from '@angular/core'

/** A line between items. */
@Directive({
  selector: 'div[lgGlassMenuSeparator], div[lgGlassDropdownMenuSeparator]',
  host: { 'data-glass-menu-separator': '' },
})
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassMenuSeparator {}

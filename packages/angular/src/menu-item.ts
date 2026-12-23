import { booleanAttribute, Directive, input } from '@angular/core'

import { MenuEntry } from './menu-entry.ts'

/** An action. Pressed (click, Enter, Space) it says so (`itemSelect`) and the menu closes. */
@Directive({
  selector: 'button[lgGlassMenuItem], button[lgGlassDropdownMenuItem]',
  host: {
    'data-glass-menu-item': '',
    '[attr.data-destructive]': "destructive() ? '' : null",
    '[attr.destructive]': 'null',
  },
})
export class GlassMenuItem extends MenuEntry {
  /** The item's value, told in the select event (`$event.detail.value`). */
  readonly value = input<string>()
  /** Painted red: an action that cannot be taken back. */
  readonly destructive = input(false, { transform: booleanAttribute })
}

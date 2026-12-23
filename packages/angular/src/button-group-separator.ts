import { Directive, inject } from '@angular/core'

import { GlassButtonGroup } from './button-group.ts'

/** A hairline between two items. It turns with the group. */
@Directive({
  selector: 'span[lgGlassButtonGroupSeparator]',
  host: {
    role: 'separator',
    'data-glass-separator': '',
    '[attr.aria-orientation]': "group.orientation() === 'vertical' ? 'horizontal' : 'vertical'",
  },
})
export class GlassButtonGroupSeparator {
  protected readonly group = inject(GlassButtonGroup)
}

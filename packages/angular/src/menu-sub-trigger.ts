import { booleanAttribute, Directive, input } from '@angular/core'

/** The row that opens a submenu: the pointer resting on it, or ArrowRight (ArrowLeft in right to left text). */
@Directive({
  selector: 'button[lgGlassMenuSubTrigger]',
  host: {
    'data-glass-menu-sub-trigger': '',
    '[attr.data-disabled]': "disabled() ? '' : null",
    '[attr.aria-disabled]': "disabled() ? 'true' : null",
    '[attr.type]': 'type()',
    '[attr.disabled]': 'null',
  },
})
export class GlassMenuSubTrigger {
  readonly disabled = input(false, { transform: booleanAttribute })
  /** The button's type. Default `button`. */
  readonly type = input<'button' | 'submit' | 'reset'>('button')
}

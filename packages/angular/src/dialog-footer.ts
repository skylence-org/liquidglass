import { Directive, input } from '@angular/core'

import { optionalBoolean } from './glass-on-host.ts'

/**
 * The answers, at the end of the pane, no more than three. Write them in the order of a row: Cancel first, the main
 * action last. One or two sit side by side, one width each, the main one trailing; two that do not fit, or three, stack,
 * the main one on top and Cancel at the bottom.
 */
@Directive({
  selector: 'div[lgGlassDialogFooter]',
  host: { 'data-glass-dialog-footer': '', '[attr.data-stack]': 'stack()', '[attr.stack]': 'null' },
})
export class GlassDialogFooter {
  /** `true` stacks the answers always, `false` keeps them in a row. Default: stacked from three. */
  readonly stack = input(undefined, { transform: optionalBoolean })
}

import { Directive } from '@angular/core'

/** Text that is not a button: a unit, a count, a label for the items next to it. */
@Directive({ selector: 'span[lgGlassButtonGroupText]', host: { 'data-glass-text': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassButtonGroupText {}

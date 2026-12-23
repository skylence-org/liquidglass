import { Directive } from '@angular/core'

/** Says what the popover is for. */
@Directive({ selector: 'p[lgGlassPopoverDescription]', host: { 'data-glass-popover-description': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassPopoverDescription {}

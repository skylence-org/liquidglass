import { Directive } from '@angular/core'

/** Names the popover. */
@Directive({ selector: 'h2[lgGlassPopoverTitle]', host: { 'data-glass-popover-title': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassPopoverTitle {}

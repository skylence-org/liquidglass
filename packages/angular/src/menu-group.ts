import { Directive } from '@angular/core'

/** Items that belong together, named by a `lgGlassMenuLabel` inside. */
@Directive({ selector: 'div[lgGlassMenuGroup]', host: { 'data-glass-menu-group': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassMenuGroup {}

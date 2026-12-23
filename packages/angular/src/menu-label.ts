import { Directive } from '@angular/core'

/** Names the items after it. */
@Directive({ selector: 'div[lgGlassMenuLabel]', host: { 'data-glass-menu-label': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassMenuLabel {}

import { Directive } from '@angular/core'

/** Says what the title cannot: short, in whole sentences, and only when it adds something. */
@Directive({ selector: 'p[lgGlassDialogDescription]', host: { 'data-glass-dialog-description': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassDialogDescription {}

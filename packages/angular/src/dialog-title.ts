import { Directive } from '@angular/core'

/** Names the dialog: what happened, in two lines at most. */
@Directive({ selector: 'h2[lgGlassDialogTitle]', host: { 'data-glass-dialog-title': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassDialogTitle {}

import { Directive } from '@angular/core'

/** An icon over the title, at its leading edge, as a Mac shows the app's icon in an alert. */
@Directive({ selector: 'div[lgGlassDialogIcon]', host: { 'aria-hidden': 'true', 'data-glass-dialog-icon': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassDialogIcon {}

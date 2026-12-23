import { Directive } from '@angular/core'

/** The keys of an item, at its end (`⌘C`). */
@Directive({ selector: 'span[lgGlassMenuShortcut]', host: { 'data-glass-menu-shortcut': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassMenuShortcut {}

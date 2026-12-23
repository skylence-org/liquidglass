import { Directive } from '@angular/core'

/** A submenu: a `lgGlassMenuSubTrigger` and a `lgGlassMenuSubContent`, inside a menu's content. */
@Directive({ selector: 'div[lgGlassMenuSub]', host: { 'data-glass-menu-sub': '' } })
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassMenuSub {}

import { Directive, input } from '@angular/core'

import { Popup } from './popup.ts'

/** How the menu was opened, which says where focus lands: the first item, the last, or the menu itself. */
export type MenuFocus = 'first' | 'last' | 'content'

/**
 * A menu of glass that opens against its button, after Liquid Glass UI's GlassMenu: a `popover` element in the top
 * layer, its items taking focus one at a time (the arrows, Home, End, typing a word). Open it with the trigger,
 * `[(open)]` or `defaultOpen`; a choice, Escape, Command-Period and a press outside close it. This holds its parts
 * together and has no element of its own: put it on an `<ng-container>`.
 *
 *     <ng-container lgGlassMenu>
 *       <button lgGlassButton lgGlassMenuTrigger>Edit</button>
 *       <div lgGlassMenuContent>
 *         <button lgGlassMenuItem (itemSelect)="copy()">Copy</button>
 *         <div lgGlassMenuSeparator></div>
 *         <button lgGlassMenuItem destructive>Delete</button>
 *       </div>
 *     </ng-container>
 *
 * The dropdown menu is the same one under names of its own, with `lgGlassDropdownMenuContent` for its list.
 */
@Directive({ selector: '[lgGlassMenu], [lgGlassDropdownMenu]' })
export class GlassMenu extends Popup {
  /** The menu lies over its button instead of beside it: `edge` from its edge, `center` round its middle. */
  readonly over = input<'edge' | 'center'>()
  /** Which way a dropdown menu with `over` comes into place: down from above (`top`, the default) or up from below (`bottom`). */
  readonly from = input<'top' | 'bottom'>()

  /** Where focus goes when it opens: a key on the trigger opens it on an item. */
  focus: MenuFocus = 'content'
}

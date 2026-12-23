import { Directive } from '@angular/core'

import { Popup } from './popup.ts'

/**
 * A small surface of glass that opens against its button, after Liquid Glass UI's GlassPopover: a `popover` element in
 * the top layer, placed against the trigger and flipped when there is no room, over the live page. Open it with the
 * trigger, `[(open)]` or `defaultOpen`; Escape, Command-Period and a press outside close it. This holds its parts
 * together and has no element of its own: put it on an `<ng-container>`.
 *
 *     <ng-container lgGlassPopover>
 *       <button lgGlassButton lgGlassPopoverTrigger>Remind me</button>
 *       <div lgGlassPopoverContent>
 *         <h2 lgGlassPopoverTitle>Remind me</h2>
 *         <button lgGlassPopoverClose>In an hour</button>
 *       </div>
 *     </ng-container>
 */
@Directive({ selector: '[lgGlassPopover]' })
export class GlassPopover extends Popup {}

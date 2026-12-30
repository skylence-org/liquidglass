import { Directive, inject, input } from '@angular/core'
import { createPopover } from '@skylence-ai/liquidglass'

import { GlassPopover } from './popover.ts'
import { PopupContent } from './popup-content.ts'

/**
 * The popover itself: placed against its trigger, 18rem wide (a class or a style for another), never a scroll box
 * itself (the glass is drawn a little past its edge): long content scrolls in an element of its own inside. It is
 * rendered shut and shown by the browser (the top layer) when the popover opens.
 */
@Directive({
  selector: 'div[lgGlassPopoverContent]',
  host: { 'data-glass-popup': 'popover', role: 'dialog', '[attr.over]': 'null', '[attr.from]': 'null' },
})
export class GlassPopoverContent extends PopupContent {
  /** Lies over the trigger instead of beside it: `edge` or `center`. */
  readonly over = input<'edge' | 'center'>()
  /** Which way it comes into place: up from below (`bottom`, the default) or down from above (`top`). */
  readonly from = input<'top' | 'bottom'>()

  protected readonly popup = inject(GlassPopover)

  constructor() {
    super()
    const { popup } = this
    this.hold(
      () => ({ over: this.over(), from: this.from() }),
      (node, options, trigger) =>
        createPopover(node, {
          ...options,
          trigger,
          // The trigger's press is the owner's to answer: the glass package only asks.
          onToggle: (next) => {
            popup.change(next, 'trigger')
            return false
          },
          onDismiss: ({ reason }) => popup.dismiss(reason),
        }),
    )
  }
}

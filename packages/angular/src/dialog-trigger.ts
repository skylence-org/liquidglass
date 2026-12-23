import { DestroyRef, Directive, inject } from '@angular/core'

import { GlassDialog } from './dialog.ts'
import { hostElement } from './made.ts'
import { onPress } from './press.ts'

/** The button that opens the dialog: put it beside `lgGlassButton`, or on a button of your own. */
@Directive({
  selector: '[lgGlassDialogTrigger]',
  host: {
    'aria-haspopup': 'dialog',
    '[attr.aria-expanded]': 'dialog.shown()',
    '[attr.aria-controls]': 'dialog.paneId()',
  },
})
export class GlassDialogTrigger {
  protected readonly dialog = inject(GlassDialog)

  constructor() {
    const { dialog } = this
    // The element the visitor presses, so a press on it is never a press outside (`[modal]="false"`).
    const element = hostElement()()
    dialog.trigger = element
    inject(DestroyRef).onDestroy(() => {
      if (dialog.trigger === element) dialog.trigger = null
    })
    onPress(() => {
      dialog.change(!dialog.shown(), 'trigger', '')
    })
  }
}

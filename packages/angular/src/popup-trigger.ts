import { DestroyRef, Directive, inject } from '@angular/core'

import { hostElement } from './made.ts'
import type { Popup } from './popup.ts'

/** What the trigger of a popover and of a menu share. The glass package hears its press. */
@Directive({
  host: {
    '[attr.aria-expanded]': 'popup.shown()',
    '[attr.aria-controls]': 'popup.contentId',
  },
})
export abstract class PopupTrigger {
  protected abstract readonly popup: Popup
  readonly #element = hostElement()()
  readonly #destroyed = inject(DestroyRef)

  /** The popup lies against this element for as long as it is there. */
  protected stand(): void {
    const { popup } = this
    popup.take(this.#element)
    this.#destroyed.onDestroy(() => {
      popup.leave(this.#element)
    })
  }
}

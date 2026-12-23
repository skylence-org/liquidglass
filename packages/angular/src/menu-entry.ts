import {
  afterNextRender,
  booleanAttribute,
  DestroyRef,
  Directive,
  inject,
  input,
  output,
  type Signal,
} from '@angular/core'
import { listenSelect, type MenuSelection } from '@skylence-ai/liquidglass'

import { hostElement } from './made.ts'
import { GlassMenu } from './menu.ts'

/** What a press on an item says; `preventDefault()` keeps the menu open (and a checkbox or a radio as it was). */
export type GlassMenuSelectEvent = CustomEvent<MenuSelection>

/** What every item of a menu that can be chosen is. */
@Directive({
  host: {
    '[attr.data-value]': 'value()',
    '[attr.data-disabled]': "disabled() ? '' : null",
    '[attr.aria-disabled]': "disabled() ? 'true' : null",
    '[attr.type]': 'type()',
    '[attr.value]': 'null',
    '[attr.disabled]': 'null',
  },
})
export abstract class MenuEntry {
  /** The item's value, told in the select event (`$event.detail.value`). */
  abstract readonly value: Signal<string | undefined>
  /** It cannot be chosen or focused by the arrows. */
  readonly disabled = input(false, { transform: booleanAttribute })
  /** The button's type. Default `button`. */
  readonly type = input<'button' | 'submit' | 'reset'>('button')
  /** It is chosen: a click, Enter or Space. */
  readonly itemSelect = output<GlassMenuSelectEvent>()

  constructor() {
    const element = hostElement()()
    const destroyed = inject(DestroyRef)
    afterNextRender(() => {
      destroyed.onDestroy(
        listenSelect(
          element,
          (event) => {
            this.itemSelect.emit(event)
            this.picked(event)
          },
          true,
        ),
      )
    })
  }

  /** Runs once the page has heard it. */
  protected picked(_event: GlassMenuSelectEvent): void {}
}

/**
 * Answers a press on an item whose state is Angular's: the glass package leaves its attributes alone. The menu closes
 * after it when the item asks for that with `data-close-on-select`.
 */
export function answered(menu: GlassMenu, event: GlassMenuSelectEvent, change: () => void): void {
  const refused = event.defaultPrevented
  event.preventDefault()
  if (refused) return
  change()
  const { target } = event
  if (target instanceof HTMLElement && Object.hasOwn(target.dataset, 'closeOnSelect')) menu.dismiss('close')
}

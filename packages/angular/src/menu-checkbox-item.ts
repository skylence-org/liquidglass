import { booleanAttribute, computed, Directive, inject, input, output, signal } from '@angular/core'

import { optionalBoolean } from './glass-on-host.ts'
import { once } from './made.ts'
import { answered, MenuEntry, type GlassMenuSelectEvent } from './menu-entry.ts'
import { GlassMenu } from './menu.ts'

/** A choice that is on or off. Pressed it flips and the menu stays open (`preventDefault()` in `itemSelect` leaves it). */
@Directive({
  selector: 'button[lgGlassMenuCheckboxItem]',
  host: {
    'data-glass-menu-checkbox-item': '',
    '[attr.data-state]': "on() ? 'checked' : 'unchecked'",
    '[attr.aria-checked]': 'on()',
    '[attr.checked]': 'null',
  },
})
export class GlassMenuCheckboxItem extends MenuEntry {
  /** The item's value, told in the select event (`$event.detail.value`). */
  readonly value = input<string>()
  /** Whether it is checked, for one its owner keeps (`[(checked)]`). */
  readonly checked = input(undefined, { transform: optionalBoolean })
  /** Whether it starts checked, for one of its own. */
  readonly defaultChecked = input(false, { transform: booleanAttribute })
  readonly checkedChange = output<boolean>()

  readonly #menu = inject(GlassMenu)
  readonly #start = once(() => this.defaultChecked())
  readonly #own = signal<boolean | null>(null)
  protected readonly on = computed(() => this.checked() ?? this.#own() ?? this.#start())

  protected override picked(event: GlassMenuSelectEvent): void {
    answered(this.#menu, event, () => {
      if (this.checked() === undefined) this.#own.set(event.detail.checked)
      this.checkedChange.emit(event.detail.checked)
    })
  }
}

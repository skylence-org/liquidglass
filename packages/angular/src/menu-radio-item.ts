import { computed, Directive, inject, input } from '@angular/core'

import { answered, MenuEntry, type GlassMenuSelectEvent } from './menu-entry.ts'
import { GlassMenuRadioGroup } from './menu-radio-group.ts'
import { GlassMenu } from './menu.ts'

/** One choice of a radio group: pressed it is the group's value, and the menu stays open. */
@Directive({
  selector: 'button[lgGlassMenuRadioItem]',
  host: {
    'data-glass-menu-radio-item': '',
    '[attr.data-state]': "on() ? 'checked' : 'unchecked'",
    '[attr.aria-checked]': 'on()',
  },
})
export class GlassMenuRadioItem extends MenuEntry {
  /** What the group's value is when this one is chosen. */
  readonly value = input.required<string>()

  readonly #menu = inject(GlassMenu)
  readonly #group = inject(GlassMenuRadioGroup)
  protected readonly on = computed(() => this.#group.chosen() === this.value())

  protected override picked(event: GlassMenuSelectEvent): void {
    answered(this.#menu, event, () => {
      this.#group.change(this.value())
    })
  }
}

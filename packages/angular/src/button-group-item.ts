import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'

import { GlassButtonGroup } from './button-group.ts'

/** One action of the group: a plain button that lies in the group's glass. */
@Component({
  selector: 'button[lgGlassButtonGroupItem]',
  host: {
    type: 'button',
    'data-glass-item': '',
    '[attr.value]': 'value()',
    '[attr.data-glass-reveal]': "reveal() === undefined ? null : ''",
    '[attr.data-state]': "selection() === 'none' ? null : on() ? 'on' : 'off'",
    '[attr.aria-label]': 'ariaLabel() ?? reveal()',
    '[attr.role]': "selection() === 'single' ? 'radio' : null",
    '[attr.aria-checked]': "selection() === 'single' ? on() : null",
    '[attr.aria-pressed]': "selection() === 'multiple' ? on() : null",
    '[attr.reveal]': 'null',
  },
  template: `
    <ng-content />
    @if (reveal() !== undefined) {
      <span data-glass-word="" aria-hidden="true"><span>{{ reveal() }}</span></span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassButtonGroupItem {
  /** What picks the item in a group with a `selection`. */
  readonly value = input<string>()
  /**
   * The word of an item that is an icon: under the pointer or with the keyboard's focus on it the word
   * comes in beside the icon, and goes again after (under a finger it stays a moment). It is the item's
   * `aria-label` too, unless you give one. `--glass-open: 1` on the item or anything around it keeps the
   * word shown: `class="sm:[--glass-open:1]"` is a label where there is room and an icon that shows
   * its word where there is not.
   */
  readonly reveal = input<string>()
  readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' })

  readonly #group = inject(GlassButtonGroup)
  protected readonly selection = this.#group.selection
  protected readonly on = computed(() => {
    const value = this.value()
    return value !== undefined && this.#group.picked().includes(value)
  })
}

import { computed, Directive, input, output, signal } from '@angular/core'

import { once } from './made.ts'

/** Radio items of which one is chosen. */
@Directive({
  selector: 'div[lgGlassMenuRadioGroup]',
  host: { 'data-glass-menu-radio-group': '', '[attr.value]': 'null' },
})
export class GlassMenuRadioGroup {
  /** The chosen value, for a group its owner keeps (`[(value)]`). */
  readonly value = input<string>()
  /** The value it starts with, for one of its own. */
  readonly defaultValue = input<string>()
  readonly valueChange = output<string>()

  readonly #start = once(() => this.defaultValue())
  readonly #own = signal<string | null>(null)
  /** The value chosen now. */
  readonly chosen = computed(() => this.value() ?? this.#own() ?? this.#start())

  change(value: string): void {
    if (this.value() === undefined) this.#own.set(value)
    this.valueChange.emit(value)
  }
}

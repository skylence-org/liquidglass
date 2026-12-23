import { booleanAttribute, computed, Directive, input, output } from '@angular/core'

import { NativeField } from './field.ts'
import { optionalBoolean } from './glass-on-host.ts'
import { once, same } from './made.ts'

/** What a switch and a checkbox share: a native checkbox and whether it is on. */
@Directive({ host: { '[attr.checked]': 'null' } })
export abstract class Toggle extends NativeField<boolean> {
  /** Whether it is on, for one its owner keeps (`[(checked)]`). */
  readonly checked = input(undefined, { transform: optionalBoolean })
  /** Whether it starts on, for one of its own. */
  readonly defaultChecked = input(false, { transform: booleanAttribute })
  /** What a form submits while it is on. Default `on`, the browser's. */
  readonly value = input<string>()
  /** The new state, when it is toggled. */
  readonly checkedChange = output<boolean>()

  /** The attribute is what it starts as, and what a form reset goes back to. */
  readonly #start = once(() => this.kept() ?? this.defaultChecked())
  protected readonly attributes = computed(
    () => ({ ...this.common(), value: this.value(), ...this.inputAttributes(), checked: this.#start() }),
    { equal: same },
  )

  protected changed(): void {
    const { checked } = this.nativeInput().nativeElement
    this.accept(checked)
    this.checkedChange.emit(checked)
  }

  protected kept(): boolean | undefined {
    return this.checked() ?? this.written()?.value
  }

  protected read(value: unknown): boolean {
    return value === true
  }
}

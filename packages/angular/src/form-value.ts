import { Directive, signal } from '@angular/core'
import type { ControlValueAccessor } from '@angular/forms'

/** A control whose value Angular's forms can hold (`ngModel`, `formControl`), beside its owner or itself. */
@Directive()
export abstract class FormValue<T> implements ControlValueAccessor {
  /** What a form wrote, once one has. */
  protected readonly written = signal<{ readonly value: T } | null>(null)
  /** Whether a form has it disabled. */
  protected readonly off = signal(false)
  /** Counts the changes the user made: what follows it runs once the owner has answered. */
  protected readonly asked = signal(0)
  protected touched: () => void = () => {}
  #tell: (value: T) => void = () => {}

  writeValue(value: unknown): void {
    this.written.set({ value: this.read(value) })
  }

  registerOnChange(tell: (value: T) => void): void {
    this.#tell = tell
  }

  registerOnTouched(touched: () => void): void {
    this.touched = touched
  }

  setDisabledState(off: boolean): void {
    this.off.set(off)
  }

  /** The user changed it: a form hears it, and once the owner has answered the control is what the owner says. */
  protected accept(value: T): void {
    if (this.written() !== null) this.written.set({ value })
    this.#tell(value)
    this.asked.update((n) => n + 1)
  }

  /** What a form's value means here. */
  protected abstract read(value: unknown): T
}

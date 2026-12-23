import { Directive, inject, input, signal } from '@angular/core'

import { GlassDialog } from './dialog.ts'
import { onPress } from './press.ts'

/**
 * A button that closes the dialog; your own `(click)` runs first (`preventDefault()` keeps it open). Its `value` is
 * reported as the `returnValue` of `openChangeDetails`. With `type="submit"` inside a `<form method="dialog">` it
 * submits the form instead, and the form closes the dialog once it is valid.
 */
@Directive({
  selector: 'button[lgGlassDialogClose]',
  host: {
    'data-glass-dialog-close': '',
    'data-glass-dialog-hold': '',
    '[attr.data-variant]': 'variant()',
    '[attr.data-pending]': "pending() ? '' : null",
    '[attr.type]': 'type()',
    '[attr.value]': 'value()',
    '[attr.variant]': 'null',
  },
})
export class GlassDialogClose {
  /**
   * `quiet`: a soft button in the pane's own tone (Cancel, and every other answer). `solid`: the main action, in
   * Apple's blue. `destructive`: Apple's red, for an answer that destroys something the visitor did not set out to
   * destroy ("Don't Save").
   */
  readonly variant = input<'quiet' | 'solid' | 'destructive'>('quiet')
  /** The button's type. Default `button`. */
  readonly type = input<'button' | 'submit' | 'reset'>('button')
  /** What the dialog reports as the answer. */
  readonly value = input<string>()
  /**
   * Runs when it is pressed; one that returns a promise keeps the dialog open until it settles (the button is
   * `data-pending`), and one that fails keeps it open. It is called bare: give it an arrow function.
   */
  readonly action = input<(event: MouseEvent) => unknown>()

  protected readonly pending = signal(false)
  readonly #dialog = inject(GlassDialog)

  constructor() {
    onPress((event) => {
      if (this.type() === 'submit') return
      const result = this.action()?.(event)
      if (result instanceof Promise) void this.#run(result)
      else this.#answer()
    })
  }

  #answer(): void {
    this.#dialog.dismiss({ reason: 'close', returnValue: this.value() ?? '' })
  }

  async #run(result: Promise<unknown>): Promise<void> {
    this.pending.set(true)
    try {
      await result
      this.#answer()
    } catch {
      // The action failed: the dialog stays open for another try.
    } finally {
      this.pending.set(false)
    }
  }
}

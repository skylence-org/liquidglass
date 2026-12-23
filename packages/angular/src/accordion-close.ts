import { ChangeDetectionStrategy, Component, signal } from '@angular/core'

import { AccordionControl, CONTROL } from './accordion-control.ts'
import { GlassButton } from './button.ts'

/** Closes the open card, and focus returns to its pill. */
@Component({
  selector: 'span[lgGlassAccordionClose]',
  imports: [GlassButton],
  template: CONTROL,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassAccordionClose extends AccordionControl {
  protected readonly label = 'Close'
  protected readonly path = 'M18 6 6 18M6 6l12 12'
  protected readonly dimmed = signal(false)

  protected press(event: MouseEvent): void {
    // (Safari does not focus a button it is pressed with: focus goes back to the pill from here.)
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    this.accordion.closeAll()
  }
}

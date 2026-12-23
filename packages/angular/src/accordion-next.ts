import { ChangeDetectionStrategy, Component, computed } from '@angular/core'
import { neighbourOf } from '@skylence-ai/liquidglass'

import { AccordionControl, CONTROL } from './accordion-control.ts'
import { GlassButton } from './button.ts'

/** Opens the item below the open one, without closing the card. Dimmed when there is none. */
@Component({
  selector: 'span[lgGlassAccordionNext]',
  imports: [GlassButton],
  template: CONTROL,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassAccordionNext extends AccordionControl {
  protected readonly label = 'Next'
  protected readonly path = 'm6 9 6 6 6-6'
  protected readonly dimmed = computed(
    () => neighbourOf(this.accordion.items(), [...this.accordion.open()], 1) === undefined,
  )

  protected press(): void {
    this.accordion.step(1)
  }
}

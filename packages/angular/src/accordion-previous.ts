import { ChangeDetectionStrategy, Component, computed } from '@angular/core'
import { neighbourOf } from '@skylence-ai/liquidglass'

import { AccordionControl, CONTROL } from './accordion-control.ts'
import { GlassButton } from './button.ts'

/** Opens the item above the open one, without closing the card. Dimmed when there is none. */
@Component({
  selector: 'span[lgGlassAccordionPrevious]',
  imports: [GlassButton],
  template: CONTROL,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassAccordionPrevious extends AccordionControl {
  protected readonly label = 'Previous'
  protected readonly path = 'm18 15-6-6-6 6'
  protected readonly dimmed = computed(
    () => neighbourOf(this.accordion.items(), [...this.accordion.open()], -1) === undefined,
  )

  protected press(): void {
    this.accordion.step(-1)
  }
}

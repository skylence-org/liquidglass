import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'

import { GlassAccordionItem } from './accordion-item.ts'
import { GlassAccordion } from './accordion.ts'

/** The content. It is out of the page (and the tab order) while closed. A card takes focus as it opens. */
@Component({
  selector: 'div[lgGlassAccordionContent]',
  host: {
    role: 'region',
    'data-glass-accordion-panel': '',
    '[attr.id]': 'item.panelId',
    '[attr.aria-labelledby]': 'item.triggerId',
    '[attr.tabindex]': 'tiles() ? null : -1',
    '[attr.data-open]': "item.open() ? '' : null",
    '[attr.data-closed]': "item.open() ? null : ''",
  },
  template: '<div data-glass-accordion-content=""><ng-content /></div>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassAccordionContent {
  readonly #accordion = inject(GlassAccordion)
  protected readonly item = inject(GlassAccordionItem)
  protected readonly tiles = computed(() => this.#accordion.variant() === 'tiles')
}

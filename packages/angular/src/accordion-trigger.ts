import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'

import { GlassAccordionItem } from './accordion-item.ts'
import { GlassAccordion } from './accordion.ts'

/**
 * The label: put it on a heading (an `<h3>`), which holds the button that opens its item. A pill's carries a plus,
 * and goes while its card is open; a tile's carries an arrow that turns over, and closes the tile too.
 */
@Component({
  selector: 'h3[lgGlassAccordionTrigger]',
  host: { 'data-glass-accordion-heading': '' },
  template: `
    <button
      type="button"
      [attr.id]="item.triggerId"
      [attr.aria-controls]="item.panelId"
      [attr.aria-expanded]="item.open()"
      [attr.disabled]="item.disabled() ? '' : null"
      data-glass-accordion-trigger=""
    >
      @if (!tiles()) {
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          data-glass-accordion-icon=""
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M8 12h8M12 8v8" />
        </svg>
      }
      <ng-content />
      @if (tiles()) {
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          data-glass-accordion-chevron=""
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      }
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassAccordionTrigger {
  readonly #accordion = inject(GlassAccordion)
  protected readonly item = inject(GlassAccordionItem)
  protected readonly tiles = computed(() => this.#accordion.variant() === 'tiles')
}

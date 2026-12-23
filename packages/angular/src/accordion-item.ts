import { NgTemplateOutlet } from '@angular/common'
import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'

import { GlassAccordion } from './accordion.ts'
import { uniqueId } from './field.ts'

/** One item: a trigger and the content it opens. */
@Component({
  selector: 'div[lgGlassAccordionItem]',
  imports: [NgTemplateOutlet],
  host: {
    'data-glass-accordion-item': '',
    '[attr.role]': "pills() ? 'listitem' : null",
    '[attr.data-value]': 'name()',
    '[attr.data-open]': "open() ? '' : null",
    '[attr.data-closed]': "open() ? null : ''",
    '[attr.data-disabled]': "disabled() ? '' : null",
    '[attr.value]': 'null',
    '[attr.disabled]': 'null',
  },
  // What a pill shows is cut to its shape while it grows. (Not the pill itself: its glass reaches past its edge.)
  template: `
    <ng-template #content><ng-content /></ng-template>
    @if (pills()) {
      <div data-glass-accordion-clip=""><ng-container [ngTemplateOutlet]="content" /></div>
    } @else {
      <ng-container [ngTemplateOutlet]="content" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassAccordionItem {
  /** Names the item in the accordion's `value`. Without one it gets an id of its own, so the steps still reach it. */
  readonly value = input<string>()
  /** Its trigger cannot be pressed and the keys skip it. */
  readonly disabled = input(false, { transform: booleanAttribute })

  readonly #accordion = inject(GlassAccordion)
  readonly #id = uniqueId('accordion')
  protected readonly name = computed(() => this.value() ?? this.#id)
  protected readonly pills = computed(() => this.#accordion.variant() !== 'tiles')
  /** Whether it is open. */
  readonly open = computed(() => this.#accordion.open().includes(this.name()))
  /** The ids of its trigger and its panel. */
  readonly triggerId = `${this.#id}-trigger`
  readonly panelId = `${this.#id}-panel`
}

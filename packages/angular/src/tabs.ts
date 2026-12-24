import { NgTemplateOutlet } from '@angular/common'
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  type TemplateRef,
} from '@angular/core'
import { createTabs, type GlassTabsOptions } from '@skylence-ai/liquidglass'

import { templateOf, type GlassContent } from './field.ts'
import { made } from './made.ts'
import { TabList } from './tab-list.ts'

/** One tab of a GlassTabs. */
export type GlassTabOption = {
  /** The tab's value: what `value` and `valueChange` carry, and what a GlassTabPanel is for. */
  value: string
  /** The label. */
  label?: GlassContent | undefined
  /** An icon before the label: a template with an svg, or with an element holding one. */
  icon?: TemplateRef<unknown> | undefined
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
  /** The tab's accessible name when its label is only an icon. */
  'aria-label'?: string | undefined
}

/**
 * Tabs made of glass, after Liquid Glass UI's GlassTabs: put it on a `<div>`, which becomes a tab list
 * (the WAI-ARIA tabs pattern: one tab stop, arrows, Home and End, panels the tabs control) whose
 * selection is a pill the glass slides to the chosen tab as a lens, once it can (WebGL2); before
 * that, and where it cannot, `glass.css` draws the track and the pill (`data-glass-tabs`). Use it
 * controlled (`[(value)]`) or not (`defaultValue`). The panels are elements after it, a
 * `<div lgGlassTabPanel>` each, told which tabs they belong to.
 */
@Component({
  selector: 'div[lgGlassTabs]',
  imports: [NgTemplateOutlet],
  host: {
    'data-glass-tabs': '',
    '[attr.aria-orientation]': 'orientation()',
    '[attr.data-orientation]': 'orientation()',
    '[attr.data-glass-size]': 'size()',
    '[attr.orientation]': 'null',
    '[attr.size]': 'null',
  },
  template: `
    <ng-template #plain let-text>{{ text }}</ng-template>
    @for (option of options(); track option.value) {
      <button
        type="button"
        role="tab"
        [attr.id]="tabId(option.value)"
        [attr.data-value]="option.value"
        [attr.aria-selected]="option.value === selected()"
        [attr.aria-controls]="panels() > 0 ? panelId(option.value) : null"
        [attr.aria-label]="option['aria-label']"
        [attr.tabindex]="option.value === stop() ? 0 : -1"
        [attr.disabled]="option.disabled === true ? '' : null"
      >
        <ng-container [ngTemplateOutlet]="option.icon ?? null" />
        @if (option.label !== undefined) {
          <ng-container
            [ngTemplateOutlet]="templateOf(option.label) ?? plain"
            [ngTemplateOutletContext]="{ $implicit: option.label }"
          />
        }
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassTabs extends TabList {
  /** The tabs, in order. */
  readonly options = input.required<readonly GlassTabOption[]>()
  /** `horizontal`: left and right arrows; `vertical`: up and down. Left out: as the tabs lie on the page. */
  readonly orientation = input<GlassTabsOptions['orientation']>()
  /** The track's size: `sm`, `md` (the default) or `lg`. */
  readonly size = input<NonNullable<GlassTabsOptions['size']>>('md')

  protected readonly tabs = this.options
  protected readonly templateOf = templateOf

  constructor() {
    super()
    const list = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    // Angular renders the marks too, so the tabs report a choice and the new value comes back as `selected`.
    const tabs = made(
      () => list,
      () => ({
        orientation: this.orientation(),
        activation: this.activation(),
        name: this.name(),
        size: this.size(),
        tier: this.tier(),
      }),
      (node, options) =>
        createTabs(node, {
          ...options,
          value: this.selected(),
          controlled: true,
          onValueChange: (next) => {
            this.choose(next)
          },
        }),
    )
    afterRenderEffect(() => {
      tabs()?.select(this.selected())
    })
  }
}

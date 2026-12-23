import { NgTemplateOutlet } from '@angular/common'
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  type TemplateRef,
} from '@angular/core'
import { createTabs, type GlassTabsOptions } from '@skylence-ai/liquidglass'

import { templateOf, uniqueId, type GlassContent } from './field.ts'
import { made, once } from './made.ts'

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

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')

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
    role: 'tablist',
    'data-glass-tabs': '',
    '[attr.id]': 'id()',
    '[attr.aria-orientation]': 'orientation()',
    '[attr.data-orientation]': 'orientation()',
    '[attr.data-glass-size]': 'size()',
    '[attr.value]': 'null',
    '[attr.orientation]': 'null',
    '[attr.activation]': 'null',
    '[attr.name]': 'null',
    '[attr.size]': 'null',
    '[attr.tier]': 'null',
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
export class GlassTabs {
  /** The tabs, in order. */
  readonly options = input.required<readonly GlassTabOption[]>()
  /** The selected tab's value, for tabs the page owns (`[(value)]`); null for none. */
  readonly value = input<string | null>()
  /** The first selected tab's value, for tabs of their own. Default the first tab that is not disabled. */
  readonly defaultValue = input<string | null>()
  /** The value of the tab the user chose. */
  readonly valueChange = output<string>()
  /** `horizontal`: left and right arrows; `vertical`: up and down. Left out: as the tabs lie on the page. */
  readonly orientation = input<GlassTabsOptions['orientation']>()
  /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
  readonly activation = input<GlassTabsOptions['activation']>()
  /** A hidden input of this name submits the value with the form around the tabs. */
  readonly name = input<string>()
  /** The track's size: `sm`, `md` (the default) or `lg`. */
  readonly size = input<NonNullable<GlassTabsOptions['size']>>('md')
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  readonly tier = input<GlassTabsOptions['tier']>()
  readonly id = input<string>()

  protected readonly templateOf = templateOf
  readonly #own = uniqueId('tabs')
  readonly #base = computed(() => this.id() ?? this.#own)
  readonly #first = computed(() => this.options().find((option) => option.disabled !== true)?.value ?? null)
  /** The tab the user chose, in tabs of their own. */
  readonly #chosen = signal<string | null>(null)
  readonly #start = once(() => {
    const value = this.defaultValue()
    return value === undefined ? this.#first() : value
  })
  /** The selected tab's value, null for none. */
  readonly selected = computed(() => {
    const value = this.value()
    return value === undefined ? (this.#chosen() ?? this.#start()) : value
  })
  /** The one tab stop: the selected tab, else (none is) the first that can be reached. */
  protected readonly stop = computed(() =>
    this.options().some((option) => option.value === this.selected()) ? this.selected() : this.#first(),
  )
  /** How many panels belong to these tabs. */
  protected readonly panels = signal(0)

  constructor() {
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
            if (this.value() === undefined) this.#chosen.set(next)
            this.valueChange.emit(next)
          },
        }),
    )
    afterRenderEffect(() => {
      tabs()?.select(this.selected())
    })
  }

  /** The id of the tab of this value. */
  tabId(value: string): string {
    return `${this.#base()}-tab-${slug(value)}`
  }

  /** The id of the panel of the tab of this value. */
  panelId(value: string): string {
    return `${this.#base()}-panel-${slug(value)}`
  }

  /** A panel says that it is there; the function it is given says that it is gone. */
  join(): () => void {
    this.panels.update((n) => n + 1)
    return () => {
      this.panels.update((n) => n - 1)
    }
  }
}

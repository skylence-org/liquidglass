import { computed, Directive, input, output, signal, type Signal } from '@angular/core'
import type { GlassTabsOptions } from '@skylence-ai/liquidglass'

import { uniqueId } from './ids.ts'
import { once } from './made.ts'

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')

/** What GlassTabs and GlassTabBar share: the value of a tab list, its one tab stop, and the ids that tie its tabs to their panels. */
@Directive({
  host: {
    role: 'tablist',
    '[attr.id]': 'id()',
    '[attr.value]': 'null',
    '[attr.activation]': 'null',
    '[attr.name]': 'null',
    '[attr.tier]': 'null',
  },
})
export abstract class TabList {
  /** The selected tab's value, for a list the page owns (`[(value)]`); null for none. */
  readonly value = input<string | null>()
  /** The first selected tab's value, for a list of its own. Default the first tab that is not disabled. */
  readonly defaultValue = input<string | null>()
  /** The value of the tab the user chose. */
  readonly valueChange = output<string>()
  /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
  readonly activation = input<GlassTabsOptions['activation']>()
  /** A hidden input of this name submits the value with the form around the list. */
  readonly name = input<string>()
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  readonly tier = input<GlassTabsOptions['tier']>()
  readonly id = input<string>()

  /** The list's tabs, in order. */
  protected abstract readonly tabs: Signal<readonly { value: string; disabled?: boolean | undefined }[]>

  readonly #own = uniqueId('tabs')
  readonly #base = computed(() => this.id() ?? this.#own)
  readonly #first = computed(() => this.tabs().find((tab) => tab.disabled !== true)?.value ?? null)
  /** The tab the user chose, in a list of its own. */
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
    this.tabs().some((tab) => tab.value === this.selected()) ? this.selected() : this.#first(),
  )
  /** How many panels belong to this list. */
  protected readonly panels = signal(0)

  /** The user chose this tab: the glass package reports it, and Angular renders the marks. */
  protected choose(next: string): void {
    if (this.value() === undefined) this.#chosen.set(next)
    this.valueChange.emit(next)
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

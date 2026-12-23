import { NgTemplateOutlet } from '@angular/common'
import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
  viewChild,
  type ElementRef,
} from '@angular/core'
import {
  SEARCH,
  SEARCH_HEIGHT,
  SEARCH_OPTICS,
  searchStatus,
  type GlassMaterial,
  type GlassOptics,
  type GlassTempo,
  type GlassTier,
} from '@skylence-ai/liquidglass'

import { caretAfter, templateOf, uniqueId, writeValue, type GlassContent } from './field.ts'
import { glassOn, numberOr, type GlassBackdrop } from './glass-on-host.ts'
import { once } from './made.ts'
import { searchMotion } from './search-motion.ts'
import { SearchPlaceholder } from './search-placeholder.ts'
import { searchKey, searchState, type GlassSearchItem, type GlassSearchLayer, type SearchRow } from './search-state.ts'
import { SEARCH_TEMPLATE } from './search-template.ts'

export type { GlassSearchItem, GlassSearchLayer } from './search-state.ts'

/**
 * A search field made of glass, after Liquid Glass UI's GlassSearch: put it on a `<div>`. It looks in several layers at
 * once (apps, files, people: whatever you name) and opens into its results, one body of glass throughout. Left empty
 * under focus or the pointer it lets its layers out as droplets at its end; typing melts them back in, ranks what the
 * layers have, and completes the text with the best match (Tab or the right arrow take it). It is a combobox
 * over a native `<input>`: the arrow keys move through the results, Enter runs the highlighted one, Escape
 * empties the field, Backspace in the empty field lets a chosen layer go.
 *
 * The field's width is yours (a class or a style: it is 20 rem, at most the room it has, until you say
 * otherwise). Where the glass cannot draw it, `glass.css` gives it a frosted look with round buttons.
 */
@Component({
  selector: 'div[lgGlassSearch]',
  imports: [NgTemplateOutlet, SearchPlaceholder],
  host: {
    role: 'search',
    'data-glass-search': '',
    '[attr.data-glass-arrive]': "arrive() ? '' : null",
    '[attr.data-disabled]': "disabled() ? '' : null",
    '[attr.data-open]': "s.open() || m.leaving() ? '' : null",
    '(focusin)': 'm.focused.set(true)',
    '(focusout)': 'left($event)',
    '(pointerenter)': "$event.pointerType === 'mouse' && m.hovered.set(true)",
    '(pointerleave)': 'm.hovered.set(false)',
    '[attr.label]': 'null',
    '[attr.placeholder]': 'null',
    '[attr.name]': 'null',
    '[attr.disabled]': 'null',
    '[attr.query]': 'null',
    '[attr.layer]': 'null',
    '[attr.limit]': 'null',
    '[attr.arrive]': 'null',
    '[attr.empty]': 'null',
    '[attr.material]': 'null',
    '[attr.tint]': 'null',
    '[attr.blur]': 'null',
    '[attr.tempo]': 'null',
    '[attr.tier]': 'null',
  },
  template: SEARCH_TEMPLATE,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassSearch {
  /** The layers the field looks in. A droplet and a chip each: pressing one narrows the search to it. */
  readonly layers = input.required<readonly GlassSearchLayer[]>()
  /** The field's accessible name. */
  readonly label = input.required<string>()
  readonly placeholder = input<string>()
  /** The name the typed text is submitted under, in a form. */
  readonly name = input<string>()
  readonly disabled = input(false, { transform: booleanAttribute })
  /**
   * Runs when a result is chosen: Enter on the highlighted one, or a press. Return a promise and the field empties once
   * it has settled (unless something was typed meanwhile); a failed one keeps the text. It is called bare: give it an
   * arrow function.
   */
  readonly action = input<(item: GlassSearchItem, layer: GlassSearchLayer) => unknown>()
  /** The text typed, for a field its owner keeps (`[(query)]`). */
  readonly query = input<string>()
  /** The text it starts with, for a field of its own. */
  readonly defaultQuery = input('')
  readonly queryChange = output<string>()
  /** The layer the field looks in alone (its `value`; `null`: every layer), for a field its owner keeps (`[(layer)]`). */
  readonly layer = input<string | null>()
  /** The layer it starts in, for a field of its own. */
  readonly defaultLayer = input<string | null>(null)
  readonly layerChange = output<string | null>()
  /** How long the empty field waits, under focus or the pointer, before its layers bud off, in ms. Default 2000. */
  readonly layersAfter = input(2000, { transform: numberOr(2000) })
  /** Play the field's arrival when it is first shown: it comes in a little large, out of a blur. Default false. */
  readonly arrive = input(false, { transform: booleanAttribute })
  /** Shown when nothing matches: a text or a template. */
  readonly empty = input<GlassContent>('No results')
  /** What a screen reader is told of the results, given how many there are (0 too). Default: `No results`, `1 result`, `2 results`. It is called bare: give it an arrow function. */
  readonly status = input<(results: number) => string>()
  /** The most results listed at once. Default 50. */
  readonly limit = input(50, { transform: numberOr(50) })
  /** Glass look. Default `clear`; `tinted` is the field's own background colour. */
  readonly material = input<GlassMaterial>()
  /** Clear glass: how much tint covers the backdrop (0 to 1, default 0.74). */
  readonly tint = input(0.74, { transform: numberOr(0.74) })
  /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3.5). */
  readonly blur = input(3.5, { transform: numberOr(3.5) })
  /** Fine-tuning of the glass, merged over the field's own. */
  readonly optics = input<GlassOptics>()
  /** `quick`: the field grows into its results in 250 ms and shuts in 200, not in about 640 ms and 1.6 s. Default: the page's tempo. */
  readonly tempo = input<GlassTempo>()
  /** The image or canvas under the field, an `ElementRef` to it, or a CSS selector: the glass draws itself from it (the webgl2 tier). */
  readonly backdrop = input<GlassBackdrop | string>()
  /** The highest tier to use. */
  readonly tier = input<GlassTier>()

  /** The native input inside. */
  readonly nativeInput = viewChild.required<ElementRef<HTMLInputElement>>('native')
  protected readonly field = viewChild.required<ElementRef<HTMLElement>>('field')
  protected readonly body = viewChild.required<ElementRef<HTMLElement>>('body')

  readonly #id = uniqueId('search')
  protected readonly listId = `${this.#id}-list`
  protected readonly templateOf = templateOf
  protected readonly step = SEARCH_HEIGHT + SEARCH.gap
  protected readonly s = searchState(
    {
      layers: this.layers,
      limit: this.limit,
      query: this.query,
      layer: this.layer,
      defaultQuery: this.defaultQuery,
      defaultLayer: this.defaultLayer,
      onQuery: (query) => {
        this.queryChange.emit(query)
      },
      onLayer: (layer) => {
        this.layerChange.emit(layer)
      },
      act: (item, layer) => this.action()?.(item, layer),
    },
    () => this.nativeInput().nativeElement,
  )
  protected readonly m = searchMotion({
    host: () => this.field().nativeElement,
    body: () => this.body().nativeElement,
    layers: this.layers,
    active: this.s.active,
    open: this.s.open,
    disabled: this.disabled,
    layersAfter: this.layersAfter,
    tempo: this.tempo,
    live: computed(() => ({ rows: this.s.rows(), chips: this.s.chips(), root: this.s.chosen() === null })),
  })
  /** The attribute is the text it starts with: from here on the state's is written into the input, and it with it. */
  protected readonly first = once(() => this.s.query())
  /** Counts what the user typed: a text the owner refuses is put back. */
  readonly #typed = signal(0)
  /** The room at the end of the text (px), and how long it takes to change (ms). */
  protected readonly end = computed(() => (this.m.apart() ? this.m.room() + 8 : 14))
  protected readonly time = computed(() => {
    const { on, back } = this.m.quick() ? { on: 250, back: 200 } : { on: SEARCH.rowMs, back: SEARCH.rowBackMs }
    return this.m.apart() ? on : back
  })
  protected readonly listed = computed(() => (this.s.open() ? this.s.rows() : []))
  protected readonly active = computed(() => {
    const current = this.s.current()
    return this.s.open() && current !== undefined ? this.optionId(current) : null
  })
  /** The best match, whose icon is at the field's end once the field has it back. Another match is another icon, which comes in anew. */
  protected readonly best = computed(() => {
    const current = this.s.current()
    return this.s.open() && !this.m.melting() && current !== undefined ? [current] : []
  })
  protected readonly said = computed(() => {
    if (!this.s.open() || this.s.loading()) return ''
    return (this.status() ?? searchStatus)(this.s.rows().length)
  })

  constructor() {
    glassOn(
      () => this.field().nativeElement,
      () => {
        const optics = this.optics()
        return {
          kind: 'field',
          material: this.material(),
          tint: this.tint(),
          blur: this.blur(),
          backdrop: this.backdrop(),
          tier: this.tier(),
          restHeight: SEARCH_HEIGHT,
          optics: { ...SEARCH_OPTICS, ...optics, dark: { ...SEARCH_OPTICS.dark, ...optics?.dark } },
        }
      },
    )
    afterRenderEffect(() => {
      this.#typed()
      writeValue(this.nativeInput().nativeElement, this.s.query())
    })
    caretAfter(this.nativeInput)
  }

  protected iconOf(row: SearchRow): GlassSearchLayer['icon'] {
    return row.item.icon ?? row.layer.icon
  }

  protected optionId(row: SearchRow): string {
    return `${this.#id}-${row.key}`
  }

  protected marked(row: SearchRow): boolean {
    return row.key === this.s.current()?.key
  }

  protected over(row: SearchRow): void {
    if (!this.marked(row) && row.item.disabled !== true) this.s.mark(row.key)
  }

  protected typed(): void {
    this.s.type(this.nativeInput().nativeElement.value)
    this.#typed.update((n) => n + 1)
  }

  protected key(event: KeyboardEvent): void {
    searchKey(this.s, this.nativeInput().nativeElement, event)
  }

  protected left({ currentTarget: root, relatedTarget: to }: FocusEvent): void {
    if (!(root instanceof Node && to instanceof Node && root.contains(to))) this.m.focused.set(false)
  }

  /** A press on the field's own glass (not on a button or a result) goes to the text. */
  protected pressed(event: Event): void {
    if (this.disabled()) return
    if (event.target instanceof Element && event.target.closest('button, input, [role="option"]') !== null) return
    event.preventDefault()
    this.nativeInput().nativeElement.focus()
  }
}

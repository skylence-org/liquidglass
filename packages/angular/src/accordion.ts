import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core'
import {
  createAccordion,
  type AccordionEntry,
  type AccordionTempo,
  type AccordionVariant,
  type GlassOptics,
  type GlassTier,
} from '@skylence-ai/liquidglass'

import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { hostElement, made, once } from './made.ts'
import { injectGlassTempo } from './tempo.ts'

/** Whether two lists of values say the same: another array of the same ones moves nothing. */
const sameValues = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value, at) => value === b[at])

/**
 * An accordion of glass, after Liquid Glass UI's GlassAccordion. `variant="pills"` (the default) is a
 * list of glass pills that each grow into a card holding their content, in width and height together,
 * while the others make room; up, down and close buttons step from card to card. `variant="tiles"`
 * is a block of glass tiles that lie against each other and part to let one open.
 *
 *     <div lgGlassAccordion>
 *       <div lgGlassAccordionList>
 *         <div lgGlassAccordionItem value="salah">
 *           <h3 lgGlassAccordionTrigger>Salah</h3>
 *           <div lgGlassAccordionContent>Five prayers a day.</div>
 *         </div>
 *       </div>
 *     </div>
 *
 * The behaviour is the WAI-ARIA accordion's on native elements: each trigger is a `<button>` in a
 * heading, so Enter, Space and `disabled` are the browser's, and the arrow keys, Home and End move
 * between triggers. One item is open at a time unless `multiple`. Use it controlled (`[(value)]`) or
 * not (`defaultValue`). Each item wears card glass, drawn over a `backdrop` on the webgl2 tier and by
 * `glass.css` (`data-glass-accordion`) everywhere else. The height motion follows `prefers-reduced-motion`.
 */
@Component({
  selector: 'div[lgGlassAccordion]',
  host: {
    'data-glass-accordion': '',
    '[attr.data-glass-variant]': 'variant()',
    '[attr.data-glass-tempo]': "pace() === 'quick' ? 'quick' : null",
    // The same tint and frost in CSS, until the glass draws (and where it cannot).
    '[style.--glass-accordion-tint]': 'cover()',
    '[style.--glass-accordion-blur]': 'frost()',
    '[attr.variant]': 'null',
    '[attr.multiple]': 'null',
    '[attr.collapsible]': 'null',
    '[attr.bounce]': 'null',
    '[attr.tempo]': 'null',
    '[attr.tint]': 'null',
    '[attr.blur]': 'null',
    '[attr.live]': 'null',
    '[attr.tier]': 'null',
  },
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassAccordion {
  /** `pills` (the default): pills that each open into a card. `tiles`: a block of tiles that part to let one open. */
  readonly variant = input<AccordionVariant>('pills')
  /** More than one item open at a time. Default false. */
  readonly multiple = input(undefined, { transform: optionalBoolean })
  /** The open item can be closed (by pressing it, and Escape on pills). `false` keeps one open. Default true. */
  readonly collapsible = input(undefined, { transform: optionalBoolean })
  /** The `value`s of the open items, for an accordion its owner keeps (`[(value)]`). */
  readonly value = input<readonly string[]>()
  /** The items open to begin with, for an accordion of its own. */
  readonly defaultValue = input<readonly string[]>([])
  /** The items that should be open, when a press, a key or a step asks for a change. */
  readonly valueChange = output<string[]>()
  /** Tiles: whether the height goes a little past its size before it settles. Default true. */
  readonly bounce = input(undefined, { transform: optionalBoolean })
  /** `quick`: a pill grows in 300 ms and shrinks in 250, tiles part and close in 250. Default: the page's tempo. */
  readonly tempo = input<AccordionTempo>()
  /** The glass: how much tint covers what is behind (0 to 1). Default 0.6. */
  readonly tint = input(undefined, { transform: optionalNumber })
  /** The glass: how much it frosts what is behind, in px like CSS `blur()`. Default 10.25. */
  readonly blur = input(undefined, { transform: optionalNumber })
  /** Fine-tuning of the glass, merged over the accordion's own. */
  readonly optics = input<GlassOptics>()
  /** The picture under the items, for the webgl2 tier: an image or canvas, or an `ElementRef` to it. */
  readonly backdrop = input<GlassBackdrop>()
  /** Redraw the backdrop on every frame. */
  readonly live = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier>()

  protected readonly pace = injectGlassTempo(this.tempo)
  protected readonly cover = computed(() => {
    const tint = this.tint()
    return tint === undefined ? undefined : `${Math.min(1, Math.max(0, tint)) * 100}%`
  })
  protected readonly frost = computed(() => {
    const blur = this.blur()
    return blur === undefined ? undefined : `${Math.max(0, blur)}px`
  })

  readonly #start = once(() => this.defaultValue())
  /** The items the user left open, in an accordion of its own. */
  readonly #own = signal<readonly string[] | null>(null)
  /** The `value`s of the open items. */
  readonly open = computed(() => this.value() ?? this.#own() ?? this.#start(), { equal: sameValues })
  readonly #items = signal<AccordionEntry[]>([])
  /** The items there are, in the order of the page. */
  readonly items = this.#items.asReadonly()
  // The accordion is controlled from here, always: it asks, and the state answers.
  readonly #made = made(
    hostElement(),
    () => ({
      variant: this.variant(),
      multiple: this.multiple(),
      collapsible: this.collapsible(),
      bounce: this.bounce(),
      tempo: this.tempo(),
      tint: this.tint(),
      blur: this.blur(),
      optics: this.optics(),
      backdrop: sourceOf(this.backdrop()),
      live: this.live(),
      tier: this.tier(),
    }),
    (node, options) =>
      createAccordion(node, {
        ...options,
        value: [...this.open()],
        onValueChange: (next) => {
          if (this.value() === undefined) this.#own.set(next)
          this.valueChange.emit(next)
        },
        onItemsChange: (now) => {
          this.#items.set(now)
        },
      }),
  )

  constructor() {
    afterRenderEffect(() => {
      this.#made()?.setValue([...this.open()])
    })
  }

  /** Opens the item `offset` places from the open one, without closing the card. */
  step(offset: -1 | 1): void {
    this.#made()?.step(offset)
  }

  /** Closes every item; focus returns to the pill of the card that had it. */
  closeAll(): void {
    this.#made()?.closeAll()
  }
}

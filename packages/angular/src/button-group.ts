import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core'
import {
  createButtonGroup,
  type ButtonGroupOrientation,
  type ButtonGroupSelection,
  type GlassMaterial,
  type GlassTempo,
  type GlassTier,
} from '@skylence-ai/liquidglass'

import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { hostElement, made, once } from './made.ts'

export type GlassButtonGroupSize = 'sm' | 'md' | 'lg'

/**
 * Related buttons in one body of glass, after Liquid Glass UI's GlassButtonGroup: put it on a `<div>`, and
 * `lgGlassButtonGroupItem` on the plain `<button>`s in it. The body is a button's glass, so pointing at any of them
 * swells the whole body and a press grows it. The group is a toolbar: one tab stop, and the arrow keys (Home
 * and End too) move between its items. `selection` makes them a choice: `single` is a radio group (the
 * arrow keys pick), `multiple` toggle buttons (`aria-pressed`); use it controlled (`[(value)]`) or not
 * (`defaultValue`). A group that holds other groups keeps them together and apart: it has no body, only
 * space between them, and the toolbar's keys reach all of their items. Its look before the glass draws, and where
 * it cannot, comes from `glass.css` (`data-glass-button-group`). Tinted glass is white unless you give the group a colour.
 */
@Component({
  selector: 'div[lgGlassButtonGroup]',
  host: {
    'data-glass-button-group': '',
    '[attr.data-glass]': "frame() ? null : ''",
    '[attr.data-glass-size]': 'size()',
    '[attr.data-glass-orientation]': 'orientation()',
    '[attr.data-glass-tempo]': 'tempo()',
    '[attr.data-glass-material]': "material() === 'tinted' && !frame() ? 'tinted' : null",
    '[attr.role]': "inner ? 'group' : selection() === 'single' ? 'radiogroup' : 'toolbar'",
    '[attr.aria-orientation]': 'inner ? null : orientation()',
    '[attr.orientation]': 'null',
    '[attr.size]': 'null',
    '[attr.disabled]': 'null',
    '[attr.loop]': 'null',
    '[attr.selection]': 'null',
    '[attr.tempo]': 'null',
    '[attr.material]': 'null',
    '[attr.tier]': 'null',
  },
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassButtonGroup {
  /** Side by side (default) or stacked: which arrow keys move, and how the body is shaped. */
  readonly orientation = input<ButtonGroupOrientation>('horizontal')
  /** Height of the items: 28, 32 or 40 px (the body is 8 px, or 4 px for `sm`, taller). Default `md`. */
  readonly size = input<GlassButtonGroupSize>('md')
  /** Stops every item from being used. They stay reachable with the arrow keys, so the group keeps its tab stop. */
  readonly disabled = input(false, { transform: booleanAttribute })
  /** Whether the arrow keys wrap from the last item to the first. Default true. Set on the outermost group. */
  readonly loop = input(undefined, { transform: optionalBoolean })
  /** `none` (the default: actions), `single` (one item picked, as a radio group) or `multiple` (toggle buttons). Give each item a `value`. */
  readonly selection = input<ButtonGroupSelection>('none')
  /** The picked items' values, for a group its owner keeps (`[(value)]`). */
  readonly value = input<readonly string[]>()
  /** The picked items' values at the start, for a group that keeps its own state. */
  readonly defaultValue = input<readonly string[]>([])
  /** The picked values, when the user changes them. */
  readonly valueChange = output<string[]>()
  /** Its own tempo, over the page's (`setGlassTempo`): marked on the group as `data-glass-tempo`, for what changes inside it. Set it on the outermost group. */
  readonly tempo = input<GlassTempo>()
  readonly refraction = input(undefined, { transform: optionalNumber })
  readonly bevel = input(undefined, { transform: optionalNumber })
  readonly tint = input(undefined, { transform: optionalNumber })
  /** `tinted` (the default) or `clear`, over a `backdrop`. */
  readonly material = input<GlassMaterial>('tinted')
  /** The image or canvas under the group, or an `ElementRef` to it, for clear glass. */
  readonly backdrop = input<GlassBackdrop>()
  readonly live = input(undefined, { transform: optionalBoolean })
  readonly interactive = input(undefined, { transform: optionalBoolean })
  readonly pull = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier | undefined>()

  readonly #around = inject(GlassButtonGroup, { optional: true, skipSelf: true })
  /** The outermost group is the toolbar, the groups in it are its groups. */
  protected readonly inner = this.#around !== null
  readonly #held = signal(0)
  /** Whether it holds groups: a frame. */
  protected readonly frame = computed(() => this.#held() > 0)
  readonly #start = once(() => this.defaultValue())
  /** What the user picked, in a group that keeps its own state. */
  readonly #own = signal<readonly string[] | null>(null)
  /** The picked items' values. */
  readonly picked = computed(() => this.value() ?? this.#own() ?? this.#start())

  constructor() {
    this.#around?.hold(inject(DestroyRef))
    const group = made(
      hostElement(),
      () => ({
        orientation: this.orientation(),
        selection: this.selection(),
        loop: this.loop(),
        refraction: this.refraction(),
        bevel: this.bevel(),
        tint: this.tint(),
        material: this.material(),
        backdrop: sourceOf(this.backdrop()),
        live: this.live(),
        interactive: this.interactive(),
        pull: this.pull(),
        tier: this.tier(),
      }),
      (node, options) => {
        const it = createButtonGroup(node, {
          ...options,
          value: this.picked(),
          disabled: this.disabled(),
          onValueChange: (next) => {
            if (this.value() === undefined) this.#own.set(next)
            this.valueChange.emit(next)
            // A choice its owner refuses changes nothing here: the group is told what stands.
            it.setValue(untracked(this.picked))
          },
        })
        return it
      },
    )
    afterRenderEffect(() => {
      group()?.setValue(this.picked())
    })
    afterRenderEffect(() => {
      group()?.setDisabled(this.disabled())
    })
  }

  /** Said by a group inside, for as long as it is there. */
  protected hold(there: DestroyRef): void {
    this.#held.update((count) => count + 1)
    there.onDestroy(() => {
      this.#held.update((count) => count - 1)
    })
  }
}

import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
} from '@angular/core'
import {
  badgeAttributes,
  badgeText,
  createBadge,
  variantOf,
  type BadgeVariant,
  type GlassBadgeOptions,
} from '@skylence-ai/liquidglass'

import { optionalBoolean, optionalNumber } from './glass-on-host.ts'
import { made, same } from './made.ts'

/**
 * A badge made of glass, after Liquid Glass UI's GlassBadge: put it on a `<span>` with a `label` that
 * flows through it, a `count` (over `max`: "99+"; `hideZero` hides it at 0) or as a `dot`. Its text is
 * always in the page as text for assistive technology (`aria-label` names it, `announce` makes it a
 * live region). The label is an input, not the span's content: the glass draws it, so an element
 * inside it would have nothing to show. The glass draws the badge once it can (WebGL2); before that,
 * and where it cannot, `glass.css` (`data-glass-badge`) does, with the label flowing as a CSS marquee.
 */
@Component({
  selector: 'span[lgGlassBadge]',
  host: {
    'data-glass-badge': '',
    '[attr.data-glass-badge-variant]': 'shown()',
    '[attr.role]': "marks().get('role')",
    '[attr.aria-label]': "marks().get('aria-label')",
    '[attr.aria-hidden]': "marks().get('aria-hidden') === 'true' ? 'true' : null",
    '[attr.hidden]': "marks().get('hidden')",
    '[style.--glass-badge-color]': 'color()',
    '[attr.variant]': 'null',
    '[attr.label]': 'null',
    '[attr.count]': 'null',
    '[attr.max]': 'null',
    '[attr.color]': 'null',
    '[attr.tier]': 'null',
  },
  template: '<span data-glass-badge-text="">{{ text() }}</span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassBadge {
  readonly variant = input<BadgeVariant>()
  /** The text that flows through the badge. */
  readonly label = input<string>()
  readonly count = input(undefined, { transform: optionalNumber })
  /** Over it, "99+". Default 99. */
  readonly max = input(undefined, { transform: optionalNumber })
  /** Hides it at a count of 0. */
  readonly hideZero = input(undefined, { transform: optionalBoolean })
  readonly speed = input(undefined, { transform: optionalNumber })
  readonly tint = input(undefined, { transform: optionalNumber })
  readonly dotColor = input<string>()
  /** Makes it a live region: a new count is read out. */
  readonly announce = input(undefined, { transform: optionalBoolean })
  /** The badge's accessible name where its text is not enough ("3 unread messages"). */
  readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' })
  /** The badge's colour: a hex, rgb() or named colour, or a CSS variable. Default #3291ff. */
  readonly color = input<string>()
  /** The highest tier to use. */
  readonly tier = input<GlassBadgeOptions['tier']>()

  readonly #options = computed(
    (): GlassBadgeOptions => ({
      variant: this.variant(),
      label: this.label(),
      count: this.count(),
      max: this.max(),
      hideZero: this.hideZero(),
      speed: this.speed(),
      tint: this.tint(),
      dotColor: this.dotColor(),
      announce: this.announce(),
      ariaLabel: this.ariaLabel(),
      tier: this.tier(),
    }),
    { equal: same },
  )
  /** What the badge has before the glass does (the server's, and the first paint). */
  protected readonly marks = computed(() => new Map(badgeAttributes(this.#options())))
  protected readonly shown = computed(() => variantOf(this.#options()))
  protected readonly text = computed(() => badgeText(this.#options()))

  constructor() {
    const span = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    // Made again for another tier, and told every other option as it changes.
    const badge = made(
      () => span,
      () => ({ tier: this.tier() }),
      (node) => createBadge(node, this.#options()),
    )
    afterRenderEffect(() => {
      badge()?.update(this.#options())
    })
  }
}

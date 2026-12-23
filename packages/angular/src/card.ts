import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import type { GlassMaterial, GlassOptics, GlassTier } from '@skylence-ai/liquidglass'

import { glassOnHost, optionalBoolean, optionalNumber, type GlassBackdrop } from './glass-on-host.ts'

const clamp = (v: number): number => Math.min(1, Math.max(0, v))

/**
 * A card made of glass, after Liquid Glass UI's GlassCard: put it on a real `<div>`
 * (`<div lgGlassCard>`) your content sits on, and every attribute, class, style and event of yours
 * stays on it. Its face frosts and tints whatever lies behind it (a `backdrop`), so the text stays
 * readable, and its rim pulls it towards the centre; tinted glass (`material="tinted"`) is the
 * card's own background colour, with no backdrop. It stays still under the pointer, as a card holds
 * content: a press only lights it where it lands. Its look before the glass draws, and where it
 * cannot, comes from `glass.css` (`data-glass-card`): 28 px corners unless yours, a tint and a frost
 * in CSS, and a soft drop shadow it keeps on every tier. Size and padding are yours.
 */
@Component({
  selector: 'div[lgGlassCard]',
  host: {
    'data-glass': '',
    'data-glass-card': '',
    '[attr.data-glass-material]': "material() === 'tinted' ? 'tinted' : null",
    // The same tint and frost in CSS, until the glass draws.
    '[style.--glass-card-tint]': 'tintCss()',
    '[style.--glass-card-tint-dark]': 'tintCss()',
    '[style.--glass-card-blur]': 'blurCss()',
  },
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassCard {
  /** Glass look. Default `clear`: frosts and bends the backdrop. `tinted` takes the card's own background colour. */
  readonly material = input<GlassMaterial | undefined>()
  /** Clear glass: how much tint covers the backdrop (0 to 1). Default 0.85 of white on a light page, 0.62 of a dark grey on a dark one; yours applies to both. */
  readonly tint = input(undefined, { transform: optionalNumber })
  /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3). `0` shows it sharp. */
  readonly blur = input(undefined, { transform: optionalNumber })
  /** Upload and redraw the backdrop on every frame, for a canvas that changes behind the card. Default false. */
  readonly live = input(undefined, { transform: optionalBoolean })
  /** Fine-tuning of the glass: tint colour, lines along the rim, frost mix, bend and saturation. Merged over the card's own. */
  readonly optics = input<GlassOptics | undefined>()
  /** The image or canvas under the card, or an `ElementRef` to it: the glass draws itself from it (the webgl2 tier). A string is a selector for the closest ancestor to draw from. */
  readonly backdrop = input<GlassBackdrop | string>()
  /** The highest tier to use. */
  readonly tier = input<GlassTier | undefined>()

  protected readonly tintCss = computed(() => {
    const tint = this.tint()
    return tint === undefined ? null : `${clamp(tint) * 100}%`
  })
  protected readonly blurCss = computed(() => {
    const blur = this.blur()
    return blur === undefined ? null : `${Math.max(0, blur)}px`
  })

  constructor() {
    const optics = this.optics
    glassOnHost(() => ({
      material: this.material(),
      tint: this.tint(),
      blur: this.blur(),
      live: this.live(),
      backdrop: this.backdrop(),
      tier: this.tier(),
      kind: 'card',
      // Read on demand: the glass hangs on the optics' content, not on the object an input is set to.
      get optics() {
        return optics()
      },
    }))
  }
}

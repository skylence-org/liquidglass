import { afterRenderEffect, Directive, input } from '@angular/core'
import type { Align, BackdropSource, GlassOptics, GlassTier, Side } from '@skylence-ai/liquidglass'

import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { hostElement, made, type Given } from './made.ts'
import type { Popup } from './popup.ts'

/** What the glass package is given for any popup. */
type Look = {
  tint: number | undefined
  blur: number | undefined
  optics: GlassOptics | undefined
  backdrop: BackdropSource | undefined
  live: boolean | undefined
  tier: GlassTier | undefined
  side: Side | undefined
  align: Align | undefined
  sideOffset: number | undefined
  alignOffset: number | undefined
  closeOnEscape: boolean | undefined
  closeOnOutsidePress: boolean | undefined
}

type Pane = { show(): void; close(): void; destroy(): void }

/** What the content of a popover and of a menu share: its glass, its place, and that it shows when the popup is open. */
@Directive({
  host: {
    popover: 'manual',
    'data-glass-card': '',
    tabindex: '-1',
    '[attr.id]': 'id() ?? popup.contentId',
    '[attr.data-glass-tempo]': 'popup.tempo()',
    '[attr.tint]': 'null',
    '[attr.blur]': 'null',
    '[attr.live]': 'null',
    '[attr.tier]': 'null',
    '[attr.side]': 'null',
    '[attr.align]': 'null',
  },
})
export abstract class PopupContent {
  /** An id of your own, for the one the trigger names. */
  readonly id = input<string>()
  /** The glass's tint (0 to 1, default 0.6). */
  readonly tint = input(undefined, { transform: optionalNumber })
  /** The glass's frost in CSS px (default 10.25). */
  readonly blur = input(undefined, { transform: optionalNumber })
  /** Fine-tuning of the glass, over the popup's own. */
  readonly optics = input<GlassOptics>()
  /** The picture of the page behind it, or an `ElementRef` to it (the webgl2 tier); without one it is the css material. */
  readonly backdrop = input<GlassBackdrop>()
  readonly live = input(undefined, { transform: optionalBoolean })
  readonly tier = input<GlassTier>()
  /** Which side of the trigger it lies on (default `bottom`); it flips when there is no room. */
  readonly side = input<Side>()
  /** How it lines up along that side (default `center`; a menu's is `start`). */
  readonly align = input<Align>()
  /** The gap between the trigger and the popup, in px (default 8; the dropdown menu's is 12). */
  readonly sideOffset = input(undefined, { transform: optionalNumber })
  readonly alignOffset = input(undefined, { transform: optionalNumber })
  /** Escape and Command-Period ask to close it (default true). */
  readonly closeOnEscape = input(undefined, { transform: optionalBoolean })
  /** A press outside, focus moving on and Tab out ask to close it (default true); `false` keeps it open through all three. */
  readonly closeOnOutsidePress = input(undefined, { transform: optionalBoolean })

  protected abstract readonly popup: Popup
  readonly #element = hostElement()

  /** Makes the popup on the host for as long as there is a trigger, and shows it while `popup` is open. */
  protected hold<K extends object>(
    kind: () => K,
    make: (node: HTMLElement, options: Given<Look & K>, trigger: HTMLElement) => Pane,
  ): void {
    const { popup } = this
    const pane = made(
      () => (popup.trigger() === null ? undefined : this.#element()),
      () => ({ ...this.#look(), ...kind() }),
      (node, options) => {
        const trigger = popup.trigger()
        if (trigger === null) throw new Error('A popup is made against its trigger.')
        return make(node, options, trigger)
      },
    )
    afterRenderEffect(() => {
      const now = pane()
      if (popup.shown()) now?.show()
      else now?.close()
    })
  }

  #look(): Look {
    return {
      tint: this.tint(),
      blur: this.blur(),
      optics: this.optics(),
      backdrop: sourceOf(this.backdrop()),
      live: this.live(),
      tier: this.tier(),
      side: this.side(),
      align: this.align(),
      sideOffset: this.sideOffset(),
      alignOffset: this.alignOffset(),
      closeOnEscape: this.closeOnEscape(),
      closeOnOutsidePress: this.closeOnOutsidePress(),
    }
  }
}

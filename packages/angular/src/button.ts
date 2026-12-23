import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import type { GlassMaterial, GlassTempo, GlassTier } from '@skylence-ai/liquidglass'

import { glassOnHost, optionalBoolean, optionalNumber, type GlassBackdrop } from './glass-on-host.ts'

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

/**
 * A button made of glass, after Liquid Glass UI's GlassButton: put it on a real `<button>`
 * (`<button lgGlassButton>`, type `button` unless you say otherwise), which is the glass itself, so
 * focus, the keyboard, `disabled` and forms are the browser's own, and every attribute, class and
 * event of yours stays on it. It answers the pointer and the keys (`interactive`, default true)
 * once it draws on the webgl2 tier: clear glass from a `backdrop`, tinted glass
 * (`material="tinted"`, in the button's own background colour: give it one with a class or a
 * style) with none. Held and dragged, it follows the pointer a little way, stretches along the pull
 * and swings back when let go (`pull`, default true, as theirs). Its look before that, and where
 * that cannot draw, comes from `glass.css` (`data-glass-button`), as do its sizes.
 *
 * An icon is a child with the `lgIcon` attribute, put beside the label on the side `iconPosition`
 * names (default `end`).
 */
@Component({
  selector: 'button[lgGlassButton]',
  imports: [NgTemplateOutlet],
  host: {
    'data-glass': '',
    'data-glass-button': '',
    '[attr.data-glass-size]': 'size()',
    '[attr.data-glass-material]': "material() === 'tinted' ? 'tinted' : null",
    '[attr.data-glass-tempo]': 'tempo()',
    '[attr.type]': 'type()',
  },
  template: `
    <!-- The empty container is always there: without it a button with no icon has nothing at its icon's place, and
         Angular cannot find that place again in the server's markup. -->
    <ng-template #icon><ng-container /><ng-content select="[lgIcon]" /></ng-template>
    @if (iconPosition() === 'start') {
      <ng-container [ngTemplateOutlet]="icon" />
    }
    <ng-content />
    @if (iconPosition() === 'end') {
      <ng-container [ngTemplateOutlet]="icon" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassButton {
  /** Height 32, 40, 48 or 64 px, with its padding, gap, type and icon size. Default `md`. */
  readonly size = input<GlassButtonSize>('md')
  /** Which side of the label the `lgIcon` child is on. Default `end`. */
  readonly iconPosition = input<'start' | 'end'>('end')
  /** The button's type. Default `button`, so it submits no form unless you say so. */
  readonly type = input<'button' | 'submit' | 'reset'>('button')
  readonly refraction = input(undefined, { transform: optionalNumber })
  readonly bevel = input(undefined, { transform: optionalNumber })
  readonly tint = input(undefined, { transform: optionalNumber })
  readonly material = input<GlassMaterial | undefined>()
  readonly backdrop = input<GlassBackdrop | string>()
  readonly live = input(undefined, { transform: optionalBoolean })
  /** Swell under a hover and light under a press, on the webgl2 tier. Default true. */
  readonly interactive = input(undefined, { transform: optionalBoolean })
  /** Follow a pointer that holds it and drags away. Default true. */
  readonly pull = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier | undefined>()
  /** Its own tempo, over the page's (`setGlassTempo`): marked on the button as `data-glass-tempo`, for what changes inside it. */
  readonly tempo = input<GlassTempo>()

  constructor() {
    glassOnHost(() => ({
      refraction: this.refraction(),
      bevel: this.bevel(),
      tint: this.tint(),
      material: this.material(),
      backdrop: this.backdrop(),
      live: this.live(),
      interactive: this.interactive() ?? true,
      pull: this.pull() ?? true,
      tier: this.tier(),
    }))
  }
}

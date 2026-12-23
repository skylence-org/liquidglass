import { Directive, input } from '@angular/core'
import type { GlassMaterial, GlassTier } from '@skylence-ai/liquidglass'

import { glassOnHost, optionalBoolean, optionalNumber, type GlassBackdrop } from './glass-on-host.ts'

/**
 * Puts glass on its element once it has rendered (`createGlass`), and takes it off when the element
 * goes or an option changes: React's `useGlass`, as a directive. It runs after rendering, never on
 * the server, so the server and the client render the same markup: give the element `data-glass`
 * yourself for the material's first paint. One glass per element: put it on an element no other
 * glass is on.
 *
 * ```html
 * <a lgGlass data-glass data-glass-button [backdrop]="photo" [interactive]="true" routerLink="/play">Play</a>
 * ```
 */
@Directive({ selector: '[lgGlass]' })
export class GlassDirective {
  readonly refraction = input(undefined, { transform: optionalNumber })
  readonly bevel = input(undefined, { transform: optionalNumber })
  readonly tint = input(undefined, { transform: optionalNumber })
  readonly material = input<GlassMaterial | undefined>()
  readonly backdrop = input<GlassBackdrop | string>()
  readonly live = input(undefined, { transform: optionalBoolean })
  readonly interactive = input(undefined, { transform: optionalBoolean })
  readonly pull = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier | undefined>()

  constructor() {
    glassOnHost(() => ({
      refraction: this.refraction(),
      bevel: this.bevel(),
      tint: this.tint(),
      material: this.material(),
      backdrop: this.backdrop(),
      live: this.live(),
      interactive: this.interactive(),
      pull: this.pull(),
      tier: this.tier(),
    }))
  }
}

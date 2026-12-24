/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar-motion.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/** The selection of a tab bar going up as a lens and down again. */

import type { Spring } from './motion.ts'
import { spring, stepPeriod, TAB_BAR } from './tab-bar-spring.ts'

/** The glass going up and down. */
export class Lift {
  readonly size: Spring = spring()
  readonly clear: Spring = spring()
  raised = false
  /** Let go away from its tab: the lens stays up until it is nearly there. */
  arriving = false
  lowering = false
  #raisedFor = 0

  raise(): void {
    this.arriving = this.lowering = false
    this.raised = true
    this.#raisedFor = 0
  }

  /** The press ended, with the lens this far (px) from its tab. */
  lower(far: number): void {
    this.arriving = far >= TAB_BAR.near
    this.lowering = !this.arriving
  }

  step(dt: number, far: number): boolean {
    if (this.arriving && far < TAB_BAR.near) this.lower(far)
    this.#raisedFor += dt
    if (this.lowering && this.#raisedFor >= TAB_BAR.hang) this.raised = this.lowering = false
    const to = this.raised ? 1 : 0
    const a = stepPeriod(this.size, to, TAB_BAR.rise, dt, TAB_BAR.lift)
    const b = stepPeriod(this.clear, to, this.raised ? TAB_BAR.rise : TAB_BAR.fade, dt, 2)
    return a || b
  }
}

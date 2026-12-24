/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar-motion.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. The laws and their numbers are, by its own account, those of moerat's Liquid Glass
 * (github.com/unzoid/liquid-glass, its motion/lens.ts, lift.ts, deform.ts and press.ts):
 *
 * MIT License
 *
 * Copyright (c) 2026 Glass HQ
 * Copyright (c) 2026 unzoid
 * Copyright (c) 2026 ktiays (UiUi)
 * Copyright (c) 2025-2026 ktiays (IPR)
 * Copyright (c) 2024-Present ktiays (Respring)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 * and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or
 * substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
 * BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

/**
 * The motion of a tab bar as plain state and arithmetic (no DOM): the selection that lifts into a lens
 * under a press, follows a drag, thins and lengthens with its speed and lands on a tab, and the bar
 * that swells under the press and stretches after a pointer that leaves it.
 */

import { clamp, type Spring } from './motion.ts'
import { Flex } from './tab-bar-flex.ts'
import { Lift } from './tab-bar-lift.ts'
import {
  spring,
  stepPeriod,
  TAB_BAR,
  type Period,
  type Point,
  type TabBarSize,
  type TabSlot,
} from './tab-bar-spring.ts'
import { Stretch, type Stretched } from './tab-bar-stretch.ts'

export { TAB_BAR, type Point, type TabBarSize, type TabSlot } from './tab-bar-spring.ts'

export type TabBarFrame = {
  /** The bar: how far it has been pulled (px) and its scale each way. */
  bar: Stretched
  /** The selection, in the bar's own px: its centre along the bar, its width, and how much taller than the resting pill (px) and × that it is. */
  lens: { x: number; w: number; grow: number; sy: number }
  /** How far the glass is up (0 to 1), and its size with it. */
  up: number
  size: number
  /** Something is held or still on its way: the lens is not back in the resting pill. */
  moving: boolean
  /** Nothing changed on this frame, and nothing will before the pointer moves: a press held still. */
  still: boolean
}

export class TabBarMotion {
  #size: TabBarSize
  #index: number
  readonly #x: Spring
  readonly #w: Spring
  /** Where the selection is on its way to, and how. */
  #goal: number
  #wide: number
  #how: Period = TAB_BAR.settle
  readonly #lift = new Lift()
  readonly #flex = new Flex()
  #bending = false
  readonly #bar: Stretch
  #hold: { index: number; from: Point; over: number; dragged: boolean } | null = null

  constructor(size: TabBarSize, selected: number) {
    this.#size = size
    this.#index = selected
    this.#bar = new Stretch(size)
    this.#goal = this.#centre(selected)
    this.#wide = size.slots[selected]?.w ?? size.h
    this.#x = spring(this.#goal)
    this.#w = spring(this.#wide)
  }

  get selected(): number {
    return this.#index
  }

  get held(): boolean {
    return this.#hold !== null
  }

  /** New measurements: the selection goes to where its tab is now. */
  layout(next: TabBarSize): void {
    this.#size = next
    this.#bar.layout(next)
    if (this.#hold === null) this.#travel(this.#index, this.#centre(this.#index), TAB_BAR.settle)
  }

  /** The selection is on tab `i`, at once. */
  rest(i: number): void {
    this.#index = i
    this.#travel(i, this.#centre(i), TAB_BAR.settle)
    this.#x.x = this.#goal
    this.#w.x = this.#wide
    this.#x.v = this.#w.v = 0
  }

  /** A pointer presses the bar at `p` (px from its corner). False where no tab takes it. */
  press(p: Point): boolean {
    const i = this.#tabAt(p.x)
    const slot = this.#size.slots[i]
    if (slot === undefined || slot.off === true) return false
    this.#hold = { index: i, from: p, over: i, dragged: false }
    this.#bar.pull(p, p)
    this.#travel(i, this.#centre(i), TAB_BAR.settle)
    this.#lift.raise()
    return true
  }

  /** The pointer that holds the bar is at `p` now. */
  move(p: Point): void {
    const hold = this.#hold
    if (hold === null) return
    const way = p.x - hold.from.x
    const next = this.#tabAt(p.x)
    hold.over = next >= 0 ? next : this.#nearest(p.x)
    this.#bar.pull(hold.from, p)
    if (way === 0 && !hold.dragged) return
    hold.dragged = true
    const half = (this.#size.slots[hold.over]?.w ?? this.#wide) / 2
    const to = clamp(this.#centre(hold.index) + way, half, Math.max(half, this.#size.w - half))
    this.#travel(hold.over, to, TAB_BAR.follow)
  }

  /** The pointer lets go: the selection lands on the tab under it, or (`choose` false) goes back. Returns the tab it lands on. */
  release(choose: boolean): number {
    if (this.#hold === null) return this.#index
    const { over } = this.#hold
    this.#hold = null
    this.#bar.free()
    const slot = this.#size.slots[over]
    if (choose && slot !== undefined && slot.off !== true) this.#index = over
    this.#travel(this.#index, this.#centre(this.#index), TAB_BAR.settle)
    this.#lift.lower(Math.abs(this.#x.x - this.#goal))
    return this.#index
  }

  /** Chosen from outside (a key, a controlled value): the pill slides there, and stays a pill. */
  select(i: number): void {
    if (this.#hold !== null || i === this.#index) return
    this.#index = i
    this.#travel(i, this.#centre(i), TAB_BAR.settle)
  }

  step(dt: number): TabBarFrame {
    const { w, h } = this.#size
    const slid = stepPeriod(this.#x, this.#goal, this.#how, dt)
    const sized = stepPeriod(this.#w, this.#wide, TAB_BAR.size, dt)
    const lift = this.#lift
    const lifting = lift.step(dt, Math.abs(this.#x.x - this.#goal))
    const { bar, moved } = this.#bar.step(dt, this.held)
    // (On until the lens has its own shape back: let go of sooner, it would snap to it.)
    if (lift.raised || lifting || this.#bending) {
      const more = lift.raised ? TAB_BAR.lift : 0
      const at = w / 2 + bar.x + (this.#x.x - w / 2) * bar.sx
      this.#bending = this.#flex.step(dt, at, this.#wide + more, h - 8 + more)
    } else this.#flex.reset()
    const changing = slid || sized || lifting || moved || this.#bending || lift.arriving || lift.lowering
    const { width, height, drift } = this.#flex
    const size = lift.size.x
    return {
      bar,
      lens: {
        x: this.#x.x + drift.x * width.x,
        w: (this.#w.x + TAB_BAR.lift * size) * width.x,
        grow: TAB_BAR.lift * size,
        sy: height.x,
      },
      up: clamp(lift.clear.x),
      size,
      moving: changing || this.held,
      still: !changing,
    }
  }

  #centre(i: number): number {
    return this.#size.slots[i]?.x ?? this.#size.w / 2
  }

  #travel(i: number, target: number, by: Period): void {
    this.#goal = target
    this.#wide = this.#size.slots[i]?.w ?? this.#wide
    this.#how = by
  }

  /** The tab at a point along the bar (-1: none); the chosen one keeps what it shares with its neighbours. */
  #tabAt(x: number): number {
    const inside = (s: TabSlot | undefined): boolean => s !== undefined && x >= s.x - s.w / 2 && x < s.x + s.w / 2
    return inside(this.#size.slots[this.#index]) ? this.#index : this.#size.slots.findIndex((s) => inside(s))
  }

  /** The tab nearest to a point, for a pointer that has left the bar. */
  #nearest(x: number): number {
    let best = 0
    for (const [i, slot] of this.#size.slots.entries()) {
      if (Math.abs(slot.x - x) < Math.abs(this.#centre(best) - x)) best = i
    }
    return best
  }
}

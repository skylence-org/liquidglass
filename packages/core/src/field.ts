/**
 * Field glass on one element (field-look.ts): the row of droplets budding off its end (droplets.ts),
 * stepped on the glass's frame, and the look and pose the field has on that frame.
 */

import { BudRow, dropletsOf, ride, unride, type BudShape } from './droplets.ts'
import { fieldRoom, type Field, type FieldGlass, type FieldLook } from './field-look.ts'
import type { Pose } from './pose.ts'
import type { Rgb } from './look.ts'
import { FieldHeight } from './search.ts'

export class FieldDriver {
  readonly #glass: FieldGlass
  readonly #row = new BudRow()
  #shape: BudShape = { pull: 0, swing: 0, drops: [], rides: [] }
  /** The droplets it has told where they are, to take that off them again. */
  #rode: HTMLElement[] = []
  /** A search field's height on its spring, once its host has a goal (--glass-search-height). */
  #tall: FieldHeight | null = null
  #written = ''
  #grew = false

  constructor(glass: FieldGlass) {
    this.#glass = glass
  }

  of(surface: Rgb, win: Window): Field {
    return this.#glass.of(surface, win)
  }

  /**
   * Takes the droplets a frame of `dt` seconds towards apart (the host's `data-glass-apart`) or together,
   * and tells each where it is. True while anything moves.
   */
  step(host: HTMLElement, dt: number, still: boolean): boolean {
    const found = dropletsOf(host)
    this.#row.place(
      found.map((f) => f.place),
      host.offsetWidth,
    )
    const apart = Object.hasOwn(host.dataset, 'glassApart')
    const grows = this.#grow(host, dt, still)
    const moving = (!still && this.#row.step(dt, apart)) || grows
    if (still) this.#row.rest(apart)
    // Measured on the first frame the host has a height: a hidden host (display: none) has none yet.
    if (this.#glass.restHeight === undefined && host.offsetHeight > 0) this.#glass.restHeight = host.offsetHeight
    this.#shape = this.#row.shape(this.#glass.restHeight ?? host.offsetHeight)
    this.#rode = found.map((f) => f.el)
    for (const [i, f] of found.entries()) {
      const rides = this.#shape.rides[i]
      if (rides !== undefined) ride(f.el, rides)
    }
    return moving
  }

  /**
   * A host with a `--glass-search-height` (the height of the field with its results in px, unitless, from its binding) grows to it on a
   * spring and shuts over them again: its height and its clip's are written here, before the glass is measured,
   * so the field and its glass are of the same frame. `glass-settle` is sent once it has landed. True while it moves.
   */
  #grow(host: HTMLElement, dt: number, still: boolean): boolean {
    const raw = host.style.getPropertyValue('--glass-search-height').trim()
    const goal = raw === '' ? Number.NaN : Number(raw)
    if (Number.isNaN(goal)) return false
    // As step's own measure: a hidden host (display: none) has no height to rest at yet.
    if (this.#glass.restHeight === undefined && host.offsetHeight === 0) return false
    this.#glass.restHeight ??= host.offsetHeight
    this.#tall ??= new FieldHeight(this.#glass.restHeight)
    const moving = this.#tall.step(goal, dt, still, host.dataset['glassTempo'] === 'quick')
    const height = `${this.#tall.height.toFixed(2)}px`
    if (height !== this.#written) {
      this.#written = height
      host.style.height = height
      for (const clip of host.querySelectorAll<HTMLElement>(':scope > [data-glass-clip]')) clip.style.height = height
    }
    if (this.#grew && !moving) host.dispatchEvent(new Event('glass-settle'))
    this.#grew = moving
    return moving
  }

  /** The field's look on this frame, and the pose with its body pulled back for the droplets and the room it keeps. */
  frame(field: Field, pose: Pose, height: number): { look: FieldLook; pose: Pose } {
    const { pull, swing, drops } = this.#shape
    const look = { ...field.look, restHeight: this.#glass.restHeight ?? height, pull, drops, swing }
    return { look, pose: { ...pose, half: [pose.half[0] - pull / 2, pose.half[1]], room: fieldRoom(look) } }
  }

  /** Takes what it wrote off the droplets. */
  release(): void {
    for (const el of this.#rode) unride(el)
    this.#rode = []
  }
}

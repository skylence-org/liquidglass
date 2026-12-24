/** What the painted track of a slider (slider-lens.ts, paintTrack) shows, and so what of it its next frame paints again. */

import type { ControlJob } from './control.ts'
import type { Box } from './mapping.ts'
import { MARGIN, TRACK } from './slider-lens.ts'

/** What changes as the fill goes from one fraction of the track to another, in CSS px: its end, the round cap with it. */
export function changedOf(unit: number, length: number, from: number, to: number): Box {
  const height = TRACK * unit
  const endOf = (fraction: number): number => MARGIN.x * unit + Math.max(height, fraction * Math.max(length, unit))
  const x = Math.min(endOf(from), endOf(to)) - height - 1
  const right = Math.max(endOf(from), endOf(to)) + 1
  return { x, y: MARGIN.top * unit - height / 2 - 1, width: right - x, height: height + 2 }
}

export class Painted {
  /** How far the track was filled, and the rest of what it showed: its colours and sizes (empty: it shows nothing yet). */
  #filled = 0
  #rest = ''

  /** What a track `length` CSS px long, now filled to `fraction`, paints again (control.ts). Not `fresh`: nothing, it is only lit anew. */
  next(
    fraction: number,
    rest: string,
    fresh: boolean,
    unit: number,
    length: number,
  ): Pick<ControlJob, 'repaint' | 'part'> {
    if (rest !== this.#rest) return { repaint: fresh, part: undefined }
    return { repaint: fresh && fraction !== this.#filled, part: changedOf(unit, length, this.#filled, fraction) }
  }

  /** It was painted so; or (an empty `rest`) the draw failed, and all of it is painted next. */
  shows(fraction: number, rest: string): void {
    this.#filled = fraction
    this.#rest = rest
  }
}

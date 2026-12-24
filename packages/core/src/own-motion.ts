/** Glass that moves itself (a tab bar's), in place of the swell, the pull and the light under a press that button glass has. */

import type { Box } from './mapping.ts'
import type { Pulled } from './pull.ts'
import type { BackdropSource } from './webgl.ts'

/** Such glass on this frame, as it is drawn. */
export type OwnView = {
  /** Its canvas, from its corner as it is laid out (px). */
  glass: Box
  /** Its layout box on screen: moved with it, not stretched. */
  left: number
  top: number
  /** Its backdrop, and where that lies on screen: its box, and the picture that box crops. */
  source: BackdropSource
  box: Box
  content: Box
  /** Its canvas shows something else than on the last frame. */
  fresh: boolean
}

export type OwnMotion = {
  /** Its canvas always keeps room for a stretch this long, as a share of its size. */
  readonly room: number
  /** How much of a button's flash a press gives it, 0 to 1. */
  readonly flash: number
  /** How far it has moved from where it is laid out (px), and how it is stretched along each axis. */
  readonly shift: { readonly x: number; readonly y: number }
  readonly stretch: readonly [number, number]
  /** Advances it by `dt` seconds (`still`: under reduced motion): what its element's `translate` and `scale` are on this frame. */
  step(dt: number, still: boolean): Pulled
  /**
   * Its frame is worked out, and drawn or waiting in the renderer's queue: what is drawn now comes after it. The frame has
   * read all it needs of the page by now: what is written from here on makes it work out nothing twice.
   */
  drawn(view: OwnView): void
  /** It is not drawn any more: back to rest at once. */
  reset(): void
}

/** What a popup that comes out of its button's glass is moved and drawn by. popup-growth.ts runs one; each opening has its own. */

import type { Part, Seen } from './guest.ts'
import type { Cursor } from './pose.ts'
import type { GlassTempo } from './tempo.ts'

export type Motion = {
  /** What glass.css knows it by on its way (`data-glass-growing`). */
  readonly name: string
  /** The button does not greet it when it is back. */
  readonly quiet?: boolean
  /** It is asked to open, or to shut: its first frame is next. */
  start(open: boolean): void
  /** A frame of `dt` seconds towards open or shut. True while it moves. */
  step(dt: number, open: boolean, tempo: GlassTempo): boolean
  /** At its end, with no motion. */
  jump(open: boolean): void
  /** Measures the frame, and writes what goes with the glass (the label, the content, the shadow). `drawn`: the popup's glass has drawn. */
  lay(button: Seen, popup: Seen, drawn: boolean): void
  /** What the button's glass draws of that frame, and what the popup's does; null: nothing. */
  button(own: Seen, cursor: Cursor, drawn: boolean): Part | null
  popup(own: Seen, cursor: Cursor): Part
  /** The same with the popup open and still. */
  buttonAtRest(own: Seen, cursor: Cursor): Part | null
  popupAtRest(own: Seen, cursor: Cursor): Part
  /** Nothing is left of what it wrote but what stays while the popup is `open`. */
  end(open: boolean): void
  /** The popup has gone. */
  destroy?(): void
}

/** The motion of `popup` out of `button`. `stir` asks for its frames when something moves in it while it lies open and still. */
export type Opening = (button: HTMLElement, popup: HTMLElement, stir: () => void) => Motion

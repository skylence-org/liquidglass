import type { Dismissal } from './overlay.ts'
import type { PopupGlassOptions } from './popup.ts'
import type { Align, Side } from './position.ts'
import type { GlassTier } from './tier.ts'

export type GlassMenuOptions = PopupGlassOptions & {
  /** The button that opens it: the menu lies against it, and a press on it is never a press outside. */
  trigger: HTMLElement
  /** Which side of the trigger it lies on (default `bottom`). It flips when there is no room. */
  side?: Side
  /** How it lines up along that side (default `start`). */
  align?: Align
  /** The gap between the trigger and the menu, in px (default 8). */
  sideOffset?: number
  alignOffset?: number
  /** Lies over the trigger instead of beside it: `edge` or `center`. */
  over?: 'edge' | 'center'
  /** Which way a dropdown menu with `over` comes into place: down from above (`top`, the default) or up from below (`bottom`). */
  from?: 'top' | 'bottom'
  /** An arrow at the last item goes round to the first (default true). */
  loop?: boolean
  closeOnEscape?: boolean
  closeOnOutsidePress?: boolean
  /** The visitor asked to close it: return `false` to keep it open (a controlled component). */
  onDismiss?: (dismissal: Dismissal) => boolean | void
  /** It has closed, by whatever means. */
  onHidden?: () => void
  /** The trigger asks to open or close it by a press or a key. Return `false` to leave it as it is. */
  onToggle?: (open: boolean, focus: 'first' | 'last' | 'content') => boolean | void
}

export type GlassMenu = {
  readonly open: boolean
  /** The tier drawing its glass right now: `webgl2` once it has drawn, else `css` or `svg`. */
  readonly tier: GlassTier
  /** Opens it, with focus on its first item, its last, or the menu itself (default). */
  show(focus?: 'first' | 'last' | 'content'): void
  close(): void
  /** Takes everything off: the glass, the listeners, and the attributes it set, and closes it. Safe to call twice. */
  destroy(): void
}

import type { PopupGlassOptions } from './popup.ts'
import type { Align, Side } from './position.ts'
import type { GlassTempo } from './tempo.ts'
import type { GlassTier } from './tier.ts'

export type GlassSelectOptions = PopupGlassOptions & {
  /** Which side of the button the list lies on (default `bottom`). It flips when there is no room. */
  side?: Side
  /** How it lines up along that side (default `start`). */
  align?: Align
  /** The gap between the button and the list, in px (default 12). */
  sideOffset?: number
  alignOffset?: number
  /** A field over the options that narrows them as you type, by their label or their group's name; the text is its placeholder and its name (`Search cities`). */
  search?: string
  /** Shown when nothing matches the search (default `No results`). */
  empty?: string
  /** What a screen reader is told of the search, given how many options match (0 too). Default, also where it returns `undefined`: `empty`, `1 result`, `2 results`. */
  status?: (results: number) => string | undefined
  closeOnEscape?: boolean
  closeOnOutsidePress?: boolean
  /** Starts with its list open, and `onOpenChange` is not told: for a select made again (a new look) while its list was open. */
  open?: boolean
  /** The list opened or closed, by whatever means. */
  onOpenChange?: (open: boolean) => void
}

export type GlassSelect = {
  /** Whether the list is open. */
  readonly open: boolean
  /** The tier drawing the list's glass right now: `webgl2` once it has drawn, else `css` or `svg`. */
  readonly tier: GlassTier
  /** The button that shows the value and opens the list. */
  readonly trigger: HTMLButtonElement
  /** Opens the list, on the chosen option. */
  show(): void
  close(): void
  /**
   * Reads the `<select>` again: its value, its options and whether it is disabled. Changes the page makes to it as
   * markup are seen on their own; call this after setting `select.value` or `select.selectedIndex` from a script.
   */
  sync(): void
  /** Gives it a tempo of its own, or takes it off (`undefined`: the page's). An open list stays open. */
  setTempo(tempo: GlassTempo | undefined): void
  /** Takes everything off: the button, the list, the listeners, and the attributes set on the `<select>`. Safe to call twice. */
  destroy(): void
}

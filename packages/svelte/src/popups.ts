import type {
  GlassDateReelOptions,
  GlassMenuOptions,
  GlassPopoverOptions,
  GlassSlideToConfirmOptions,
  GlassTempo,
  MenuSelection,
  OverlayReason,
} from '@skylence-ai/liquidglass'
import type { Snippet } from 'svelte'
import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements'

import type { SourceBackdrop } from './glass.js'
import type { GlassButtonProps } from './types.js'

/** Core's options as props: each may also be `undefined`. */
type Options<T> = { [K in keyof T]?: T[K] | undefined }

/** Why a popup is opening or closing: the trigger, or one of the ways a visitor closes it (a choice in a menu is `close`). */
export type PopupReason = 'trigger' | OverlayReason
export type PopupChange = { reason: PopupReason }

/** The props of a popup's root. */
export type PopupProps = {
  children?: Snippet | undefined
  /** Whether it is open: `bind:open`. */
  open?: boolean | undefined
  /** Whether it starts open, for one of its own. */
  defaultOpen?: boolean | undefined
  /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a close part or a choice. */
  onOpenChange?: ((open: boolean, details: PopupChange) => void) | undefined
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  tempo?: GlassTempo | undefined
}

export type PopupTriggerProps = GlassButtonProps & {
  /** Your own button instead of a GlassButton: a snippet, given the props to spread on it. */
  child?: Snippet<[Record<string, unknown>]> | undefined
}

/** The props of a popup's content that are its glass and its place. */
type PaneOptions =
  | 'tint'
  | 'blur'
  | 'optics'
  | 'live'
  | 'tier'
  | 'side'
  | 'align'
  | 'sideOffset'
  | 'alignOffset'
  | 'closeOnEscape'
  | 'closeOnOutsidePress'
export type PopupContentProps = HTMLAttributes<HTMLDivElement> &
  Options<Pick<GlassPopoverOptions, PaneOptions>> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
    /** The picture of the page behind it (the webgl2 tier); without one it is the css material. */
    backdrop?: SourceBackdrop
  }

export type GlassPopoverReason = PopupReason
export type GlassPopoverChange = PopupChange
export type GlassPopoverProps = PopupProps
export type GlassPopoverTriggerProps = PopupTriggerProps
/** Its `closeOnOutsidePress` is also about focus moving on and Tab out: `false` keeps it open through all three. */
export type GlassPopoverContentProps = PopupContentProps & Options<Pick<GlassPopoverOptions, 'over' | 'from'>>
export type GlassPopoverTitleProps = HTMLAttributes<HTMLHeadingElement>
export type GlassPopoverDescriptionProps = HTMLAttributes<HTMLParagraphElement>
export type GlassPopoverCloseProps = HTMLButtonAttributes & {
  /** `quiet`: a soft button in the popover's own tone. `solid`: the main action. */
  variant?: 'quiet' | 'solid' | undefined
}

export type GlassMenuReason = PopupReason
export type GlassMenuChange = PopupChange
export type GlassMenuProps = PopupProps & {
  /** The menu lies over its button instead of beside it: `edge` from its edge, `center` round its middle. */
  over?: 'edge' | 'center' | undefined
  /** Which way a dropdown menu with `over` comes into place: down from above (`top`, the default) or up from below (`bottom`). */
  from?: 'top' | 'bottom' | undefined
}
export type GlassMenuTriggerProps = PopupTriggerProps
/** An arrow at the last item goes round to the first with `loop` (default true). */
export type GlassMenuContentProps = PopupContentProps & Options<Pick<GlassMenuOptions, 'loop'>>

/** What a press on an item says; `preventDefault()` keeps the menu open (and a checkbox or a radio as it was). */
export type GlassMenuSelectEvent = CustomEvent<MenuSelection>

type ItemProps<Value> = Omit<HTMLButtonAttributes, 'value' | 'disabled'> & {
  /** The element, for `bind:ref`. */
  ref?: HTMLButtonElement | null | undefined
  /** The item's value, told in the select event (`event.detail.value`). */
  value: Value
  /** It cannot be chosen or focused by the arrows. */
  disabled?: boolean | undefined
  /** It is chosen. */
  onSelect?: ((event: GlassMenuSelectEvent) => void) | undefined
}
type Unnamed = Omit<ItemProps<string>, 'value'> & { value?: string | undefined }

export type GlassMenuItemProps = Unnamed & {
  /** Painted red: an action that cannot be taken back. */
  destructive?: boolean | undefined
}
export type GlassMenuCheckboxItemProps = Unnamed & {
  /** Whether it is checked: `bind:checked`. */
  checked?: boolean | undefined
  /** Whether it starts checked, for one of its own. */
  defaultChecked?: boolean | undefined
  onCheckedChange?: ((checked: boolean) => void) | undefined
}
export type GlassMenuRadioGroupProps = HTMLAttributes<HTMLDivElement> & {
  /** The chosen value: `bind:value`. */
  value?: string | undefined
  /** The value it starts with, for a group of its own. */
  defaultValue?: string | undefined
  onValueChange?: ((value: string) => void) | undefined
}
/** Its `value` is what the group's is when this one is chosen. */
export type GlassMenuRadioItemProps = ItemProps<string>
export type GlassMenuPartProps = HTMLAttributes<HTMLElement>
export type GlassMenuSubTriggerProps = Omit<HTMLButtonAttributes, 'disabled'> & { disabled?: boolean | undefined }

export type GlassSelectOption = {
  value: string
  /** Text only: it is rendered inside an `<option>`, which holds no markup. */
  label: string
  disabled?: boolean | undefined
  /** The name it stands under in the list: the options with the same one are gathered in an `<optgroup>`, where the first of them is. */
  group?: string | undefined
}
export type GlassSelectGroup = {
  /** What names the group. */
  label: string
  options: readonly GlassSelectOption[]
  disabled?: boolean | undefined
}
export type GlassSelectProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  Options<Pick<GlassPopoverOptions, 'sideOffset' | 'tint' | 'blur' | 'live' | 'tier'>> & {
    /** The `<select>`, for `bind:ref`. */
    ref?: HTMLSelectElement | null | undefined
    /** What names the select, above its button: text or a snippet. */
    label: string | Snippet
    /** The options, or groups of them. The value of an option is a string; `''` is the one that means nothing is chosen. */
    options: readonly (GlassSelectOption | GlassSelectGroup)[]
    /** The chosen value: `bind:value`. */
    value?: string | undefined
    /** The value to start with, for a select of its own. Without one nothing is chosen and `placeholder` shows. */
    defaultValue?: string | undefined
    /** The visitor chose a value. */
    onValueChange?: ((value: string) => void) | undefined
    /** What shows while nothing is chosen. */
    placeholder?: string | undefined
    /** A field over the options that narrows them as you type, by their label or their group's name; the text is its placeholder and its name (`Search cities`). For a long list. */
    search?: string | undefined
    /** Shown when nothing matches the search. Default `No results`. */
    empty?: string | undefined
    /** What a screen reader is told of the search, given how many options match (0 too). Default: `empty`, `1 result`, `2 results`. */
    status?: ((results: number) => string) | undefined
    disabled?: boolean | undefined
    required?: boolean | undefined
    /** The name the form sends the value under. */
    name?: string | undefined
    /** The list opened or closed. */
    onOpenChange?: ((open: boolean) => void) | undefined
    /** The picture of the page behind the list (the webgl2 tier); without one it is the css material. */
    backdrop?: SourceBackdrop
    /** `quick`: it opens in 250 ms, not 400. Default: the page's tempo (`setGlassTempo`), else `default`. */
    tempo?: GlassTempo | undefined
  }

export type GlassDateReelProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  Options<Omit<GlassDateReelOptions, 'value' | 'onValueChange'>> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
    /** The value as an ISO string ("2026-12-10T09:00", "2026-12-10" or "09:00"): `bind:value`. */
    value?: string | null | undefined
    /** The value it starts with, for a picker of its own. Left out, the reels start at now and there is no value until one is turned. */
    defaultValue?: string | null | undefined
    /** Runs once a reel has come to rest on a new entry, and at once on a change from the keyboard. */
    onValueChange?: ((value: string) => void) | undefined
  }

export type GlassSlideToConfirmProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  Options<Omit<GlassSlideToConfirmOptions, 'icon' | 'onConfirm' | 'onConfirmError'>> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
    /** The instruction, written in the track and used as the slider's name: "Slide to send $240". */
    label: string
    /** Runs once the thumb reaches the end. Return a promise to stay pending until it settles. */
    onConfirm: () => unknown
    /** Called when `onConfirm` throws or rejects; the thumb springs back to the start. */
    onConfirmError?: ((error: unknown) => void) | undefined
    /** The thumb's idle icon (default: a chevron). It fades to the check instead of bending into it. */
    icon?: Snippet | undefined
  }

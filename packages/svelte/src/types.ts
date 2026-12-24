import type {
  CheckboxShape,
  CheckboxSize,
  GlassBadgeOptions,
  GlassCheckboxOptions,
  GlassInputErrorOptions,
  GlassSliderOptions,
  GlassSwitchOptions,
  GlassTabBarOptions,
  GlassTabsOptions,
  GlassTempo,
  InputSize,
  SliderSize,
  SwitchSize,
} from '@skylence-ai/liquidglass'
import type { Snippet } from 'svelte'
import type { ClassValue, HTMLAttributes, HTMLButtonAttributes, HTMLInputAttributes } from 'svelte/elements'

import type { GlassAttachmentOptions, SourceBackdrop } from './glass.js'

/** What a button and a plain glass take of the glass's options: the rest is other components' glass. */
type PlainGlassOptions = Pick<
  GlassAttachmentOptions,
  'refraction' | 'bevel' | 'tint' | 'material' | 'backdrop' | 'live' | 'interactive' | 'pull' | 'tier'
>

export type GlassProps = HTMLAttributes<HTMLDivElement> &
  PlainGlassOptions & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
  }

export type GlassCardProps = HTMLAttributes<HTMLDivElement> &
  Pick<GlassAttachmentOptions, 'material' | 'tint' | 'blur' | 'live' | 'optics' | 'backdrop' | 'tier'> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
  }

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

export type GlassButtonProps = HTMLButtonAttributes &
  PlainGlassOptions & {
    /** The element, for `bind:ref`. */
    ref?: HTMLButtonElement | null | undefined
    /** Height 32, 40, 48 or 64 px, with its padding, gap, type and icon size. Default `md`. */
    size?: GlassButtonSize | undefined
    /** An icon, beside the label. */
    icon?: Snippet | undefined
    /** Which side of the label the icon is on. Default `end`. */
    iconPosition?: 'start' | 'end' | undefined
    /** Its own tempo, over the page's (`setGlassTempo`): marked on the button as `data-glass-tempo`, for what changes inside it. */
    tempo?: GlassTempo | undefined
  }

/** The attributes of the input inside a control, without the ones the control takes itself. */
type InputAttributes = Omit<
  HTMLInputAttributes,
  | 'type'
  | 'size'
  | 'color'
  | 'checked'
  | 'defaultChecked'
  | 'value'
  | 'defaultValue'
  | 'bind:checked'
  | 'bind:value'
  | 'bind:group'
  | 'children'
> & {
  /** The input, for `bind:ref`. */
  ref?: HTMLInputElement | null | undefined
}

/** What a switch and a checkbox share. */
type ToggleProps = InputAttributes & {
  /** Whether it is on: `bind:checked`. */
  checked?: boolean | undefined
  /** Whether it starts on, for one of its own. */
  defaultChecked?: boolean | undefined
  /** Called with the new state when it is toggled (after `onchange`). */
  onCheckedChange?: ((checked: boolean) => void) | undefined
  /** The input's value in a form. */
  value?: HTMLInputAttributes['value']
}

export type GlassSwitchProps = ToggleProps & {
  /** The track's height: `sm` 22, `md` 28 (the default) or `lg` 36 px. */
  size?: SwitchSize | undefined
  /** The track's colour while on: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
} & Omit<GlassSwitchOptions, 'size' | 'color'>

export type GlassCheckboxProps = ToggleProps & {
  /** The box's side: `sm` 18, `md` 22 (the default) or `lg` 28 px. */
  size?: CheckboxSize | undefined
  /** `rounded` (the default) or `circle`. */
  shape?: CheckboxShape | undefined
  /** The box's colour while checked: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
} & Omit<GlassCheckboxOptions, 'size' | 'shape' | 'color'>

export type GlassSliderProps = InputAttributes & {
  /** The value: `bind:value`. */
  value?: number | undefined
  /** The value it starts at, for one of its own. */
  defaultValue?: number | undefined
  /** Called with the new value when the user moves it (after `oninput`). */
  onValueChange?: ((value: number) => void) | undefined
  /** A label above the track, for the input: text or a snippet. */
  label?: string | Snippet | undefined
  /** Shows the value above the track, its digits rolling to each new one (their GlassCounter). */
  showValue?: boolean | undefined
  /** The track's height: `sm` 8, `md` 12 (the default), `lg` 18 or `xl` 26 px. */
  size?: SliderSize | undefined
  /** The filled part of the track: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
} & Omit<GlassSliderOptions, 'size' | 'color'>

export type GlassInputProps = InputAttributes & {
  /** The text: `bind:value`. */
  value?: string | number | undefined
  /** The text it starts with, for a field of its own. */
  defaultValue?: string | number | undefined
  /** Called with the new text when the user edits it (after `oninput`). */
  onValueChange?: ((value: string) => void) | undefined
  type?: HTMLInputAttributes['type']
  /** 32, 40 or 48 px tall: `sm`, `md` (the default) or `lg`. */
  size?: InputSize | undefined
  /** Something before the text: a snippet (an icon) or text (`https://`). Pressing it focuses the field. */
  start?: string | Snippet | undefined
  /** Something after the text: a snippet (an icon) or text (`.com`). */
  end?: string | Snippet | undefined
  /** A button that empties the field while it has text. Default true. */
  clearable?: boolean | undefined
  /** The clear button's accessible name. Default `Clear`: say it in your page's language. */
  clearLabel?: string | undefined
  /** Shake from side to side when the value fails its check (a submit, or `aria-invalid` coming on). Default true. */
  shake?: boolean | undefined
  /** The image or canvas under the field: the glass draws itself from it (the webgl2 tier). */
  backdrop?: SourceBackdrop
  /** The input's own class. `class` is the field's: its width (default 18rem) and the like. */
  inputClass?: ClassValue | undefined
} & Pick<GlassAttachmentOptions, 'tint' | 'blur' | 'live' | 'optics' | 'tier'>

export type GlassInputErrorProps = Pick<GlassInputErrorOptions, 'match' | 'hideAfter' | 'onShownChange'> & {
  /** The message. Write it in the page's language. */
  children: Snippet
  /** The anchor's class. */
  class?: ClassValue | undefined
}

/** One tab of a GlassTabs. */
export type GlassTabOption = {
  /** The tab's value: what `value` and `onValueChange` carry, and what a GlassTabPanel is for. */
  value: string
  /** The label (the `label` snippet, given the option, writes another). */
  label?: string | undefined
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
  /** The tab's accessible name when its label is only an icon. */
  'aria-label'?: string | undefined
}

export type GlassTabsProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** The tab list, for `bind:ref`. */
  ref?: HTMLDivElement | null | undefined
  /** The tabs, in order. */
  options: readonly GlassTabOption[]
  /** The selected tab's value: `bind:value`; null for none. */
  value?: string | null | undefined
  /** The first selected tab's value, for tabs of their own. Default the first tab that is not disabled. */
  defaultValue?: string | null | undefined
  /** Called with the value of the tab the user chose. */
  onValueChange?: ((value: string) => void) | undefined
  /** `horizontal`: left and right arrows; `vertical`: up and down. Left out: as the tabs lie on the page. */
  orientation?: GlassTabsOptions['orientation']
  /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
  activation?: GlassTabsOptions['activation']
  /** A hidden input of this name submits the value with the form around the tabs. */
  name?: string | undefined
  /** The track's size: `sm`, `md` (the default) or `lg`. */
  size?: GlassTabsOptions['size']
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: GlassTabsOptions['tier']
  /** A tab's icon, before its label. */
  icon?: Snippet<[GlassTabOption]> | undefined
  /** A tab's label, for one that is more than its option's text. */
  label?: Snippet<[GlassTabOption]> | undefined
  /** The tabs' panels (GlassTabPanel), which follow the tab list: each tab with one controls it. */
  children?: Snippet | undefined
}

export type GlassTabPanelProps = Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'id' | 'hidden'> & {
  /** The value of the tab that controls this panel. */
  value: string
}

/** One tab of a GlassTabBar. */
export type GlassTabBarItem = {
  /** The tab's value: what `value` and `onValueChange` carry, and what a GlassTabBarPanel is for. */
  value: string
  /** The label under the icon (the `label` snippet, given the item, writes another). */
  label: string
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
}

export type GlassTabBarProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** The bar, for `bind:ref`. */
  ref?: HTMLDivElement | null | undefined
  /** The tabs, in order. */
  items: readonly GlassTabBarItem[]
  /** The selected tab's value: `bind:value`; null for none. */
  value?: string | null | undefined
  /** The first selected tab's value, for a bar of its own. Default the first tab that is not disabled. */
  defaultValue?: string | null | undefined
  /** Called with the value of the tab the user chose. */
  onValueChange?: ((value: string) => void) | undefined
  /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
  activation?: GlassTabBarOptions['activation']
  /** A hidden input of this name submits the value with the form around the bar. */
  name?: string | undefined
  /**
   * What lies behind the bar: an image, a canvas or an ImageData (the variable of a `bind:this`), or a CSS selector for
   * the DOM behind it (as `GlassButton` takes it). Left out: the bar is drawn by `glass.css`, and its pill moves without the lens.
   */
  backdrop?: SourceBackdrop | string
  /** How much of the glass's own colour covers what is behind the bar, 0 to 1. Default 0.6. */
  tint?: number | undefined
  /** The backdrop changes by itself: the bar reads it again on every frame. */
  live?: boolean | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: GlassTabBarOptions['tier']
  /** A tab's icon (an svg or an image), shown at 28 px whatever its own size. */
  icon?: Snippet<[GlassTabBarItem]> | undefined
  /** A tab's label, for one that is more than its item's text. */
  label?: Snippet<[GlassTabBarItem]> | undefined
  /** The bar's panels (GlassTabBarPanel), which come before the bar in the page: each tab with one controls it. */
  children?: Snippet | undefined
}

export type GlassTabBarPanelProps = Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'id' | 'hidden'> & {
  /** The value of the tab that controls this panel. */
  value: string
}

export type GlassCounterProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  /** The outer span, for `bind:ref`. */
  ref?: HTMLSpanElement | null | undefined
  /** The number shown; its digits roll to each new one. */
  value: number
  /** The drum turns the way the value went (a slider). Without it, always onward (a counter). */
  follow?: boolean | undefined
  /** The language the number is written in, as Intl.NumberFormat takes it. Default: the reader's, so pass it for the same text on the server and in the browser. */
  locales?: Intl.LocalesArgument | undefined
  /** How the number is written, as Intl.NumberFormatOptions. */
  format?: Intl.NumberFormatOptions | undefined
}

export type GlassBadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, 'color' | 'children' | 'aria-label'> & {
  /** The badge, for `bind:ref`. */
  ref?: HTMLSpanElement | null | undefined
  /** The badge's colour: a hex, rgb() or named colour, or a CSS variable. Default #3291ff. */
  color?: string | undefined
  /** The badge's accessible name where its text is not enough ("3 unread messages"). */
  'aria-label'?: string | undefined
} & Omit<GlassBadgeOptions, 'ariaLabel'>

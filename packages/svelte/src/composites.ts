import type {
  Dismissal,
  GlassAccordionOptions,
  GlassActionButtonOptions,
  GlassButtonGroupOptions,
  GlassDialogOptions,
  GlassTempo,
  GlassToasterOptions,
  OverlayReason,
  SearchItem,
  SearchLayer,
} from '@skylence-ai/liquidglass'
import type { Snippet } from 'svelte'
import type { HTMLAttributes, HTMLButtonAttributes, HTMLDialogAttributes } from 'svelte/elements'

import type { GlassAttachmentOptions, SourceBackdrop } from './glass.js'
import type { GlassButtonProps } from './types.js'

/** Core's options as props: each may also be `undefined`. */
type Options<T> = { [K in keyof T]?: T[K] | undefined }

export type GlassAccordionProps = HTMLAttributes<HTMLDivElement> &
  Options<Omit<GlassAccordionOptions, 'value' | 'defaultValue' | 'onValueChange' | 'onItemsChange' | 'backdrop'>> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
    /** The `value`s of the open items: `bind:value`. */
    value?: readonly string[] | undefined
    /** The items open to begin with, for an accordion of its own. */
    defaultValue?: readonly string[] | undefined
    /** Called with the items that should be open when a press, a key or a step asks for a change. */
    onValueChange?: ((value: string[]) => void) | undefined
    /** The picture under the items, for the webgl2 tier. */
    backdrop?: SourceBackdrop
  }

export type GlassAccordionListProps = HTMLAttributes<HTMLDivElement>

export type GlassAccordionItemProps = HTMLAttributes<HTMLDivElement> & {
  /** Names the item in the accordion's `value`. Without one it gets an id of its own, so the steps still reach it. */
  value?: string | undefined
  /** Its trigger cannot be pressed and the keys skip it. */
  disabled?: boolean | undefined
}

export type GlassAccordionTriggerProps = HTMLButtonAttributes
export type GlassAccordionContentProps = HTMLAttributes<HTMLDivElement>

/** The up, down and close buttons: the kit's glass button. `children` replaces the icon; `class` and `style` go to the span around it. */
export type GlassAccordionControlProps = Omit<GlassButtonProps, 'size' | 'icon' | 'iconPosition' | 'disabled'>

export type GlassActionButtonProps = Omit<HTMLButtonAttributes, 'children'> &
  Omit<GlassActionButtonOptions, 'label' | 'backdrop'> &
  Pick<GlassAttachmentOptions, 'backdrop'> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLButtonElement | null | undefined
    /** The idle label, and the button's accessible name. A prop and not a snippet: the glass writes it letter by letter. */
    label: string
    /** Change it to return to idle: the button stays mounted, and a running action's result is dropped. */
    resetKey?: unknown
    /** The droplet's idle icon. Default: an arrow. */
    icon?: Snippet | undefined
  }

export type GlassButtonGroupSize = 'sm' | 'md' | 'lg'

export type GlassButtonGroupProps = HTMLAttributes<HTMLDivElement> &
  Options<Omit<GlassButtonGroupOptions, 'value' | 'onValueChange' | 'backdrop'>> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
    /** The picture under the group, for clear glass. */
    backdrop?: SourceBackdrop
    /** Height of the items: 28, 32 or 40 px (the body is 8 px, or 4 px for `sm`, taller). Default `md`. */
    size?: GlassButtonGroupSize | undefined
    /** The picked items' values: `bind:value`. */
    value?: readonly string[] | undefined
    /** The picked items' values at the start, for a group that keeps its own state. */
    defaultValue?: readonly string[] | undefined
    /** Called with the picked values when the user changes them. */
    onValueChange?: ((value: string[]) => void) | undefined
    /** Its own tempo, over the page's (`setGlassTempo`): marked on the group as `data-glass-tempo`, for what changes inside it. Set it on the outermost group. */
    tempo?: GlassTempo | undefined
    /** The group only holds other groups, and has no body of its own. It finds that out in the browser: say it for the same markup on the server. */
    frame?: boolean | undefined
  }

export type GlassButtonGroupItemProps = Omit<HTMLButtonAttributes, 'value'> & {
  /** The element, for `bind:ref`. */
  ref?: HTMLButtonElement | null | undefined
  /** What picks the item in a group with a `selection`. */
  value?: string | undefined
  /**
   * The word of an item that is an icon: under the pointer or with the keyboard's focus on it the word
   * comes in beside the icon, and goes again after (under a finger it stays a moment). It is the item's
   * `aria-label` too, unless you give one. `--glass-open: 1` on the item or anything around it keeps the
   * word shown: `class="sm:[--glass-open:1]"` is a label where there is room and an icon that shows
   * its word where there is not.
   */
  reveal?: string | undefined
}

export type GlassButtonGroupSeparatorProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'>
export type GlassButtonGroupTextProps = HTMLAttributes<HTMLSpanElement>

/** Why the dialog is opening or closing: the trigger, or one of the ways a visitor closes it. */
export type GlassDialogReason = 'trigger' | OverlayReason

export type GlassDialogChange = Omit<Dismissal, 'reason'> & { reason: GlassDialogReason }

export type GlassDialogProps = Options<Pick<GlassDialogOptions, 'modal' | 'alert'>> & {
  children?: Snippet | undefined
  /** Whether it is open: `bind:open`. */
  open?: boolean | undefined
  /** Whether it starts open, for one of its own. */
  defaultOpen?: boolean | undefined
  /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a close part, a form. */
  onOpenChange?: ((open: boolean, details: GlassDialogChange) => void) | undefined
}

export type GlassDialogTriggerProps = GlassButtonProps & {
  /** Your own button instead of a GlassButton: a snippet, given the props to spread on it. */
  child?: Snippet<[Record<string, unknown>]> | undefined
}

export type GlassDialogContentProps = Omit<HTMLDialogAttributes, 'open'> &
  Options<
    Pick<
      GlassDialogOptions,
      'dim' | 'tint' | 'blur' | 'optics' | 'live' | 'tier' | 'closeOnEscape' | 'closeOnOutsidePress'
    >
  > & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDialogElement | null | undefined
    /** The picture of the page behind the pane: with one, the pane draws on the webgl2 tier. */
    backdrop?: SourceBackdrop
    /** Keeps the dialog and its dim inside the positioned box around it (an app preview) instead of over the page; not modal. */
    inline?: boolean | undefined
  }

export type GlassDialogIconProps = HTMLAttributes<HTMLDivElement>
export type GlassDialogTitleProps = HTMLAttributes<HTMLHeadingElement>
export type GlassDialogDescriptionProps = HTMLAttributes<HTMLParagraphElement>

export type GlassDialogFooterProps = HTMLAttributes<HTMLDivElement> & {
  /** `true` stacks the answers always, `false` keeps them in a row. Default: stacked from three. */
  stack?: boolean | undefined
}

export type GlassDialogCloseProps = HTMLButtonAttributes & {
  /**
   * `quiet`: a soft button in the pane's own tone (Cancel, and every other answer). `solid`: the main action, in
   * Apple's blue. `destructive`: Apple's red, for an answer that destroys something the visitor did not set out to
   * destroy ("Don't Save").
   */
  variant?: 'quiet' | 'solid' | 'destructive' | undefined
  /** Runs when it is pressed; one that returns a Promise keeps the dialog open until it settles (the button is `data-pending`). */
  action?: ((event: MouseEvent) => unknown) | undefined
}

/** What a toaster takes: `createToaster`'s options, those of a stack that is up already read as they change. */
export type GlassToasterProps = Options<Omit<GlassToasterOptions, 'backdrop' | 'expanded' | 'container'>> & {
  /** Whether the stack is an open list: `bind:expanded`. */
  expanded?: boolean | undefined
  /** Whether it starts open, for a stack of its own. */
  defaultExpanded?: boolean | undefined
  /** Where the stack goes in the document (default `document.body`). Another container is another stack. */
  container?: HTMLElement | undefined
  /** The picture under the toasts, for the webgl2 tier. */
  backdrop?: SourceBackdrop
}

export type GlassSearchItem = SearchItem
export type GlassSearchLayer = SearchLayer

export type GlassSearchProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> &
  Pick<GlassAttachmentOptions, 'material' | 'tint' | 'blur' | 'optics' | 'backdrop' | 'tier'> & {
    /** The element, for `bind:ref`. */
    ref?: HTMLDivElement | null | undefined
    /** The layers the field looks in. A droplet and a chip each: pressing one narrows the search to it. */
    layers: readonly GlassSearchLayer[]
    /** The field's accessible name. */
    label: string
    placeholder?: string | undefined
    /** The name the typed text is submitted under, in a form. */
    name?: string | undefined
    disabled?: boolean | undefined
    /** Runs when a result is chosen: Enter on the highlighted one, or a press. Return a promise and the field empties once it has settled (unless something was typed meanwhile); a failed one keeps the text. */
    onAction?: ((item: GlassSearchItem, layer: GlassSearchLayer) => unknown) | undefined
    /** The text typed: `bind:query`. */
    query?: string | undefined
    /** The text it starts with, for a field of its own. */
    defaultQuery?: string | undefined
    onQueryChange?: ((query: string) => void) | undefined
    /** The `value` of the layer the field looks in alone (`null`: every layer): `bind:layer`. */
    layer?: string | null | undefined
    /** The layer it starts with, for a field of its own. */
    defaultLayer?: string | null | undefined
    onLayerChange?: ((layer: string | null) => void) | undefined
    /** How long the empty field waits, under focus or the pointer, before its layers bud off, in ms. Default 2000. */
    layersAfter?: number | undefined
    /** Play the field's arrival when it mounts: it comes in a little large, out of a blur. Default false. */
    arrive?: boolean | undefined
    /** An icon: a layer's (its droplet, its chip and its results), or that of the result given too. */
    icon?: Snippet<[GlassSearchLayer, GlassSearchItem?]> | undefined
    /** Shown when nothing matches: text or a snippet. Default `No results`. */
    empty?: string | Snippet | undefined
    /** What a screen reader is told of the results, given how many there are (0 too). Default: `No results`, `1 result`, `2 results`. */
    status?: ((results: number) => string) | undefined
    /** The most results listed at once. Default 50. */
    limit?: number | undefined
    /** `quick`: the field grows into its results in 250 ms and shuts in 200, not in about 640 ms and 1.6 s. */
    tempo?: GlassTempo | undefined
  }

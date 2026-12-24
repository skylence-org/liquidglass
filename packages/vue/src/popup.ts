import type {
  BackdropSource,
  GlassOptics,
  GlassOptions,
  GlassTempo,
  OverlayReason,
  Side,
  Align,
} from '@skylence-ai/liquidglass'
import { computed, onDeactivated, shallowRef, useId, watch, type ComputedRef, type ShallowRef } from 'vue'

import { useAway, useMade, type Given } from './made.ts'
import { cardProps, optional, sourceBackdrop } from './props.ts'
import { sourceOf, type SourceBackdrop } from './use-glass.ts'

/** Why a popup is opening or closing: the trigger, or one of the ways a visitor closes it (a choice in a menu is `close`). */
export type PopupReason = 'trigger' | OverlayReason
export type PopupChange = { reason: PopupReason }

/** What the parts of a popup share. */
export type Popup = {
  open: ComputedRef<boolean>
  id: string
  /** The trigger's element, once it is mounted (it may be mounted again later, and the popup follows it). */
  trigger: ShallowRef<HTMLElement | null>
  /** The popup's own tempo. */
  tempo: ComputedRef<GlassTempo | undefined>
  /** The trigger asks to open or close it. */
  change: (open: boolean, details: PopupChange) => void
  /** The visitor asked to close it; false keeps it open (the owner of a controlled popup closes it). */
  dismiss: (details: PopupChange) => false | undefined
}

/** The props of a popup's root. */
export const popupProps = {
  /** Whether it is open, for a popup its owner keeps (`v-model:open`, or with `openChange`). */
  open: optional<boolean>(Boolean),
  /** Whether it starts open, for one of its own. */
  defaultOpen: Boolean,
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  tempo: optional<GlassTempo>(String),
}

/** The events of a popup's root. */
export const popupEmits = {
  'update:open': (_open: boolean) => true,
  /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a close part or a choice. */
  openChange: (_open: boolean, _details: PopupChange) => true,
}

/** The open state of a popup, its owner's (`open`) or its own, and what its parts share. */
export function usePopup(
  props: { readonly open: boolean | undefined; readonly defaultOpen: boolean; readonly tempo: GlassTempo | undefined },
  tell: (open: boolean, details: PopupChange) => void,
): Popup {
  const own = shallowRef(props.defaultOpen)
  const change = (next: boolean, details: PopupChange): void => {
    if (props.open === undefined) own.value = next
    tell(next, details)
  }
  // Its page has been put away (`KeepAlive`): one its owner says is open is shown again when the page is back, one of its own is shut.
  onDeactivated(() => {
    if (props.open === undefined && own.value) change(false, { reason: 'hidden' })
  })
  return {
    open: computed(() => props.open ?? own.value),
    id: useId(),
    trigger: shallowRef(null),
    tempo: computed(() => props.tempo),
    change,
    dismiss: (details) => {
      const controlled = props.open !== undefined
      change(false, details)
      return controlled ? false : undefined
    },
  }
}

/** The props of a popup's content part that are its glass and its place. */
export const contentProps = {
  /** The glass's tint (0 to 1, default 0.6). */
  tint: cardProps.tint,
  /** The glass's frost in CSS px (default 10.25). */
  blur: cardProps.blur,
  /** Fine-tuning of the glass, over the popup's own. */
  optics: cardProps.optics,
  /** The picture of the page behind it, or a ref to it (the webgl2 tier); without one it is the css material. */
  backdrop: sourceBackdrop,
  live: cardProps.live,
  tier: cardProps.tier,
  /** Which side of the trigger it lies on (default `bottom`); it flips when there is no room. */
  side: optional<Side>(String),
  /** How it lines up along that side. */
  align: optional<Align>(String),
  /** The gap between the trigger and the popup, in px. */
  sideOffset: optional<number>(Number),
  alignOffset: optional<number>(Number),
  /** Escape and Command-Period ask to close it (default true). */
  closeOnEscape: optional<boolean>(Boolean),
  /** A press outside, focus moving on and Tab out ask to close it (default true); `false` keeps it open through all three. */
  closeOnOutsidePress: optional<boolean>(Boolean),
}

type Look = {
  readonly tint: number | undefined
  readonly blur: number | undefined
  readonly optics: GlassOptics | undefined
  readonly backdrop: SourceBackdrop | undefined
  readonly live: boolean | undefined
  readonly tier: GlassOptions['tier'] | undefined
  readonly side: Side | undefined
  readonly align: Align | undefined
  readonly sideOffset: number | undefined
  readonly alignOffset: number | undefined
  readonly closeOnEscape: boolean | undefined
  readonly closeOnOutsidePress: boolean | undefined
}

/** What the core is given of a content part's props. */
export const lookOf = (props: Look): Omit<Look, 'backdrop'> & { backdrop: BackdropSource | undefined } => ({
  tint: props.tint,
  blur: props.blur,
  optics: props.optics,
  backdrop: sourceOf(props.backdrop),
  live: props.live,
  tier: props.tier,
  side: props.side,
  align: props.align,
  sideOffset: props.sideOffset,
  alignOffset: props.alignOffset,
  closeOnEscape: props.closeOnEscape,
  closeOnOutsidePress: props.closeOnOutsidePress,
})

/** What a popup is made with, besides its trigger and what it asks. */
type Setup = ReturnType<typeof lookOf> & {
  over?: 'edge' | 'center' | undefined
  from?: 'top' | 'bottom' | undefined
  loop?: boolean | undefined
}
type Pane = { show: () => void; close: () => void; destroy: () => void }

/**
 * The core popup on `element`, for as long as it is mounted and has a trigger; shown and closed with `popup.open`.
 * One made again while it is open (its look changed) gives focus back to the control inside that had it.
 */
export function usePane(
  element: Readonly<ShallowRef<HTMLElement | null>>,
  popup: Popup,
  setup: () => Setup,
  make: (node: HTMLElement, options: Given<Setup>, trigger: HTMLElement) => Pane,
): void {
  let kept: HTMLElement | null = null
  const away = useAway()
  const made = useMade(
    element,
    () => (away.value || popup.trigger.value === null ? null : { ...setup(), trigger: popup.trigger.value }),
    (node, { trigger, ...given }) => {
      if (trigger === undefined) throw new Error('A popup is made against its trigger.')
      const pane = make(node, given, trigger)
      if (popup.open.value) pane.show()
      if (kept !== null && node.contains(kept)) kept.focus({ preventScroll: true })
      kept = null
      return {
        ...pane,
        destroy: () => {
          const { activeElement: active } = node.ownerDocument
          kept = active instanceof HTMLElement && node.contains(active) ? active : null
          pane.destroy()
        },
      }
    },
  )
  watch(
    popup.open,
    (open) => {
      if (open) made.value?.show()
      else made.value?.close()
    },
    { flush: 'post' },
  )
}

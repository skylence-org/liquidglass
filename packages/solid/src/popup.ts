import type { Align, BackdropSource, GlassTempo, OverlayReason, Side } from '@skylence-ai/liquidglass'
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  on,
  untrack,
  type Accessor,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { useMade, type Given } from './made.ts'
import { sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

/** Why a popup is opening or closing: the trigger, or one of the ways a visitor closes it (a choice in a menu is `close`). */
export type PopupReason = 'trigger' | OverlayReason
export type PopupChange = { reason: PopupReason }

/** The props of a popup's root. */
export type PopupProps = {
  children?: JSX.Element
  /** Whether it is open, for a popup its owner keeps: change it from `onOpenChange`. */
  open?: boolean | undefined
  /** Whether it starts open, for one of its own. */
  defaultOpen?: boolean | undefined
  /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a close part or a choice. */
  onOpenChange?: ((open: boolean, details: PopupChange) => void) | undefined
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  tempo?: GlassTempo | undefined
}

/** What the parts of a popup share. */
export type Popup = {
  open: Accessor<boolean>
  id: string
  /** The trigger's element, once it is there (it may be taken away and made again, and the popup follows it). */
  trigger: Accessor<HTMLElement | undefined>
  take: (trigger: HTMLElement) => void
  leave: (trigger: HTMLElement) => void
  /** The popup's own tempo. */
  tempo: Accessor<GlassTempo | undefined>
  /** The trigger asks to open or close it. */
  change: (open: boolean, details: PopupChange) => void
  /** The visitor asked to close it; false keeps it open (the owner of a controlled popup closes it). */
  dismiss: (details: PopupChange) => false | undefined
}

/** The open state of a popup, its owner's (`open`) or its own, and what its parts share. */
export function usePopup(props: PopupProps, name: string): Popup {
  const [own, setOwn] = createSignal(untrack(() => props.defaultOpen === true))
  const [trigger, setTrigger] = createSignal<HTMLElement>()
  const change = (next: boolean, details: PopupChange): void => {
    if (props.open === undefined) setOwn(next)
    props.onOpenChange?.(next, details)
  }
  return {
    open: createMemo(() => props.open ?? own()),
    id: `glass-${name}-${createUniqueId()}`,
    trigger,
    take: (node) => {
      setTrigger(node)
    },
    leave: (node) => {
      setTrigger((last) => (last === node ? undefined : last))
    },
    tempo: () => props.tempo,
    change,
    dismiss: (details) => {
      const controlled = props.open !== undefined
      change(false, details)
      return controlled ? false : undefined
    },
  }
}

/** The props of a popup's content part that are its glass and its place. */
export type PopupLook = {
  /** The glass's tint (0 to 1, default 0.6). */
  tint?: number | undefined
  /** The glass's frost in CSS px (default 10.25). */
  blur?: number | undefined
  /** Fine-tuning of the glass, over the popup's own. */
  optics?: UseGlassOptions['optics']
  /** The picture of the page behind it, or a function that returns it (the webgl2 tier); without one it is the css material. */
  backdrop?: SourceBackdrop
  live?: boolean | undefined
  tier?: UseGlassOptions['tier']
  /** Which side of the trigger it lies on (default `bottom`); it flips when there is no room. */
  side?: Side | undefined
  /** How it lines up along that side (default `center`; a menu's is `start`). */
  align?: Align | undefined
  /** The gap between the trigger and the popup, in px (default 8; the dropdown menu's is 12). */
  sideOffset?: number | undefined
  alignOffset?: number | undefined
  /** Escape and Command-Period ask to close it (default true). */
  closeOnEscape?: boolean | undefined
  /** A press outside, focus moving on and Tab out ask to close it (default true); `false` keeps it open through all three. */
  closeOnOutsidePress?: boolean | undefined
}

export type PopupContentProps = PopupLook & ComponentProps<'div'>

/** The names of those props, for `splitProps`. */
export const lookKeys = [
  'tint',
  'blur',
  'optics',
  'backdrop',
  'live',
  'tier',
  'side',
  'align',
  'sideOffset',
  'alignOffset',
  'closeOnEscape',
  'closeOnOutsidePress',
] as const

/** What the core is given of them. */
const lookOf = (look: PopupLook): Omit<PopupLook, 'backdrop'> & { backdrop: BackdropSource | undefined } => ({
  ...look,
  backdrop: sourceOf(look.backdrop),
})

/** What only some popups take. */
type Kind = { over?: 'edge' | 'center' | undefined; from?: 'top' | 'bottom' | undefined; loop?: boolean | undefined }
type Setup = ReturnType<typeof lookOf> & Kind
type Pane = { show: () => void; close: () => void; destroy: () => void }

/**
 * The core popup on `element`, for as long as it is mounted and has a trigger; shown and closed with `popup.open`.
 * One made again while it is open (its look changed) gives focus back to the control inside that had it.
 */
export function usePane(
  element: () => HTMLElement | undefined,
  popup: Popup,
  setup: () => PopupLook & Kind,
  make: (node: HTMLElement, options: Given<Setup>, trigger: HTMLElement) => Pane,
): void {
  let kept: HTMLElement | null = null
  const made = useMade(
    () => (popup.trigger() === undefined ? undefined : element()),
    () => {
      const { over, from, loop, ...look } = setup()
      return { ...lookOf(look), over, from, loop }
    },
    (node, options) => {
      const trigger = popup.trigger()
      if (trigger === undefined) throw new Error('A popup is made against its trigger.')
      const pane = make(node, options, trigger)
      if (popup.open()) pane.show()
      if (kept !== null && node.contains(kept)) kept.focus({ preventScroll: true })
      kept = null
      return {
        show: pane.show,
        close: pane.close,
        destroy: () => {
          const { activeElement: active } = node.ownerDocument
          kept = active instanceof HTMLElement && node.contains(active) ? active : null
          pane.destroy()
        },
      }
    },
  )
  createEffect(
    on(
      popup.open,
      (open) => {
        if (open) made()?.show()
        else made()?.close()
      },
      { defer: true },
    ),
  )
}

import { type GlassTempo, type OverlayReason } from '@skylence-ai/liquidglass'
import { createContext, use, type Context, type RefObject } from 'react'

/** Why the popover is opening or closing: the trigger, or one of the ways a visitor closes it. */
export type GlassPopoverReason = 'trigger' | OverlayReason

export type GlassPopoverChange = { reason: GlassPopoverReason }

export type PopoverState = {
  open: boolean
  id: string
  /** The trigger's element, once it is mounted (it may be mounted again later, and the popover follows it). */
  trigger: HTMLElement | null
  /** What the trigger's ref is set through. */
  triggerRef: RefObject<HTMLElement | null>
  /** The popover's own tempo. */
  tempo: GlassTempo | undefined
  /** The trigger asks to open or close it, or the owner does. */
  change: (open: boolean, details: GlassPopoverChange) => void
  /** The visitor asked to close it; false keeps it open (the owner of a controlled popover closes it). */
  dismiss: (details: GlassPopoverChange) => false | undefined
}

export const PopoverContext: Context<PopoverState | null> = createContext<PopoverState | null>(null)

export function usePopover(): PopoverState {
  const state = use(PopoverContext)
  if (state === null) throw new Error('A GlassPopover part must be inside a GlassPopover.')
  return state
}

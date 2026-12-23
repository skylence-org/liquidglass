import { type Dismissal, type OverlayReason } from '@skylence-ai/liquidglass'
import { createContext, use, type Context, type RefObject } from 'react'

/** Why the dialog is opening or closing: the trigger, or one of the ways a visitor closes it. */
export type GlassDialogReason = 'trigger' | OverlayReason

export type GlassDialogChange = {
  reason: GlassDialogReason
  /** The `value` of the close part that answered it, or ''. */
  returnValue: string
}

export type DialogState = {
  open: boolean
  alert: boolean
  modal: boolean | 'trap-focus'
  /** The content's id: its own, else one made here. */
  id: string
  /** The content says which id it has of its own. */
  name: (id?: string) => void
  trigger: RefObject<HTMLElement | null>
  returnValue: RefObject<string>
  /** The trigger asks to open, or the owner asks to close. */
  change: (open: boolean, details: GlassDialogChange) => void
  /** The visitor asked to close it; false keeps it open (the owner of a controlled dialog closes it). */
  dismiss: (dismissal: Dismissal) => boolean | undefined
}

export const DialogContext: Context<DialogState | null> = createContext<DialogState | null>(null)

export function useDialog(): DialogState {
  const state = use(DialogContext)
  if (state === null) throw new Error('A GlassDialog part must be inside a GlassDialog.')
  return state
}

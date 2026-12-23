import type { Dismissal, OverlayReason } from '@skylence-ai/liquidglass'
import { createContext, useContext, type Accessor, type Context } from 'solid-js'

/** Why the dialog is opening or closing: the trigger, or one of the ways a visitor closes it. */
export type GlassDialogReason = 'trigger' | OverlayReason

export type GlassDialogChange = {
  reason: GlassDialogReason
  /** The `value` of the close part that answered it, or ''. */
  returnValue: string
}

export type DialogState = {
  open: Accessor<boolean>
  alert: Accessor<boolean>
  modal: Accessor<boolean | 'trap-focus'>
  /** The content's id: its own, else one made here. */
  id: Accessor<string>
  /** The content says which id it has of its own. */
  name: (id?: string) => void
  /** The element that opens it, once it is there. */
  trigger: { element?: HTMLElement }
  /** The value of the close part that answered it last. */
  answer: () => string
  /** The trigger asks to open, or the owner asks to close. */
  change: (open: boolean, details: GlassDialogChange) => void
  /** The visitor asked to close it; false keeps it open (the owner of a controlled dialog closes it). */
  dismiss: (dismissal: Dismissal) => boolean | undefined
}

export const DialogContext: Context<DialogState | undefined> = createContext<DialogState>()

export function useDialog(): DialogState {
  const state = useContext(DialogContext)
  if (state === undefined) throw new Error('A GlassDialog part must be inside a GlassDialog.')
  return state
}

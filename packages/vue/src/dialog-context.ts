import type { Dismissal, OverlayReason } from '@skylence-ai/liquidglass'
import { inject, type InjectionKey, type Ref } from 'vue'

/** Why the dialog is opening or closing: the trigger, or one of the ways a visitor closes it. */
export type GlassDialogReason = 'trigger' | OverlayReason

export type GlassDialogChange = {
  reason: GlassDialogReason
  /** The `value` of the close part that answered it, or ''. */
  returnValue: string
}

export type DialogState = {
  open: Readonly<Ref<boolean>>
  alert: Readonly<Ref<boolean>>
  modal: Readonly<Ref<boolean | 'trap-focus'>>
  /** The content's id: its own, else one made here. */
  id: Readonly<Ref<string>>
  /** The id the content has of its own. */
  named: Ref<string | undefined>
  trigger: Ref<HTMLElement | null>
  /** What the last change reported as its answer. */
  answer: () => string
  /** The trigger asks to open, or the owner asks to close. */
  change: (open: boolean, details: GlassDialogChange) => void
  /** The visitor asked to close it; false keeps it open (the owner of a controlled dialog closes it). */
  dismiss: (dismissal: Dismissal) => boolean | undefined
}

export const DIALOG: InjectionKey<DialogState> = Symbol('GlassDialog')

export function useDialog(): DialogState {
  const state = inject(DIALOG, null)
  if (state === null) throw new Error('A GlassDialog part must be inside a GlassDialog.')
  return state
}

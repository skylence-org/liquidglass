import type { GlassDialogOptions } from '@skylence-ai/liquidglass'
import { getContext, setContext } from 'svelte'

import type { GlassDialogChange } from './composites.js'

/** What the parts of a dialog share. */
export type DialogState = {
  readonly open: boolean
  readonly alert: boolean
  readonly modal: NonNullable<GlassDialogOptions['modal']>
  /** The content's id: its own, else one made here. */
  readonly id: string
  /** The id the content has of its own. */
  named: string | undefined
  /** The button that opens it: a press on it is never a press outside. */
  trigger: Element | null
  /** The `value` of the close part that answered it, or ''. */
  returnValue: string
  /** The trigger asks to open or close it, or the visitor asked to close it. False when its owner keeps it as it was. */
  change(open: boolean, details: GlassDialogChange): boolean
}

const DIALOG = Symbol('GlassDialog')

export function shareDialog(dialog: DialogState): void {
  setContext(DIALOG, dialog)
}

export function dialogAround(): DialogState {
  const dialog = getContext<DialogState | undefined>(DIALOG)
  if (dialog === undefined) throw new Error('A GlassDialog part must be inside a GlassDialog.')
  return dialog
}

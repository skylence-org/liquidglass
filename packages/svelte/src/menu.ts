import { listenSelect } from '@skylence-ai/liquidglass'
import { getContext, setContext } from 'svelte'
import type { Attachment } from 'svelte/attachments'

import type { Popup } from './popup.svelte.js'
import type { GlassMenuSelectEvent } from './popups.js'

/** Calls `handle` for the presses on an item: `{@attach selects(handle)}`. */
export function selects(handle: (event: GlassMenuSelectEvent) => void): Attachment<HTMLElement> {
  return (node) => listenSelect(node, handle, true)
}

/**
 * A choice that the item answers itself, its state being its owner's: `choose` runs unless `onSelect` prevented it.
 * The core is kept from answering it too, so the menu closes from here when the item asks for it with
 * `data-close-on-select`.
 */
export function answered(
  event: GlassMenuSelectEvent,
  menu: Popup,
  onSelect: ((event: GlassMenuSelectEvent) => void) | undefined,
  choose: () => void,
): void {
  onSelect?.(event)
  const { defaultPrevented, target } = event
  event.preventDefault()
  if (defaultPrevented) return
  choose()
  if (target instanceof HTMLElement && Object.hasOwn(target.dataset, 'closeOnSelect')) menu.dismiss({ reason: 'close' })
}

/** The chosen value of a radio group. */
export type Radio = { readonly value: string | undefined; change(value: string): void }

const RADIO = Symbol('GlassMenuRadioGroup')

export function shareRadio(radio: Radio): void {
  setContext(RADIO, radio)
}

export function radioAround(): Radio {
  const radio = getContext<Radio | undefined>(RADIO)
  if (radio === undefined) throw new Error('A GlassMenuRadioItem must be inside a GlassMenuRadioGroup.')
  return radio
}

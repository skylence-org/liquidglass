import { type GlassTempo, type OverlayReason } from '@skylence-ai/liquidglass'
import { createContext, use, type Context, type RefObject } from 'react'

/** Why the menu is opening or closing: the trigger, or one of the ways a visitor closes it (a choice is `close`). */
export type GlassMenuReason = 'trigger' | OverlayReason

export type GlassMenuChange = { reason: GlassMenuReason }

/** How the menu was opened, which says where focus lands: the first item, the last, or the menu itself. */
export type MenuFocus = 'first' | 'last' | 'content'

export type MenuState = {
  open: boolean
  id: string
  /** The trigger's element, once it is mounted (it may be mounted again later, and the menu follows it). */
  trigger: HTMLElement | null
  /** What the trigger's ref is set through. */
  triggerRef: RefObject<HTMLElement | null>
  /** Where focus goes when the trigger opens it (a key opens it on an item). */
  focus: RefObject<MenuFocus>
  /** The menu's `over`: it lies over its button. */
  over: 'edge' | 'center' | undefined
  /** The menu's `from`: which way it comes into place over its button. */
  from: 'top' | 'bottom' | undefined
  /** The menu's own tempo. */
  tempo: GlassTempo | undefined
  /** The trigger asks to open or close it, or the owner does. */
  change: (open: boolean, details: GlassMenuChange) => void
  /** The visitor asked to close it; false keeps it open (the owner of a controlled menu closes it). */
  dismiss: (details: GlassMenuChange) => false | undefined
}

export const MenuContext: Context<MenuState | null> = createContext<MenuState | null>(null)

export function useMenu(): MenuState {
  const state = use(MenuContext)
  if (state === null) throw new Error('A GlassMenu part must be inside a GlassMenu.')
  return state
}

/** The chosen value of a radio group. */
export type RadioState = { value: string | undefined; change: (value: string) => void }

export const RadioContext: Context<RadioState | null> = createContext<RadioState | null>(null)

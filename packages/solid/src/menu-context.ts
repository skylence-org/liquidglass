import { createContext, useContext, type Accessor, type Context } from 'solid-js'

import type { Popup } from './popup.ts'

/** How the menu was opened, which says where focus lands: the first item, the last, or the menu itself. */
export type MenuFocus = 'first' | 'last' | 'content'

export type Menu = Popup & {
  /** Where focus goes when the trigger opens it (a key opens it on an item). */
  focus: { at: MenuFocus }
  /** The menu's `over`: it lies over its button. */
  over: Accessor<'edge' | 'center' | undefined>
  /** The menu's `from`: which way it comes into place over its button. */
  from: Accessor<'top' | 'bottom' | undefined>
}

export const MenuContext: Context<Menu | undefined> = createContext<Menu>()

export function useMenu(): Menu {
  const menu = useContext(MenuContext)
  if (menu === undefined) throw new Error('A GlassMenu part must be inside a GlassMenu.')
  return menu
}

/** The chosen value of a radio group. */
export type Radio = { value: Accessor<string | undefined>; change: (value: string) => void }

export const RadioContext: Context<Radio | undefined> = createContext<Radio>()

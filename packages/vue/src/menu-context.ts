import { inject, type ComputedRef, type InjectionKey } from 'vue'

import type { Popup } from './popup.ts'

/** How the menu was opened, which says where focus lands: the first item, the last, or the menu itself. */
export type MenuFocus = 'first' | 'last' | 'content'

export type Menu = Popup & {
  /** Where focus goes when the trigger opens it (a key opens it on an item). */
  focus: MenuFocus
  /** The menu's `over`: it lies over its button. */
  over: ComputedRef<'edge' | 'center' | undefined>
  /** The menu's `from`: which way it comes into place over its button. */
  from: () => 'top' | 'bottom' | undefined
}

export const MENU: InjectionKey<Menu> = Symbol('GlassMenu')

export function useMenu(): Menu {
  const menu = inject(MENU, null)
  if (menu === null) throw new Error('A GlassMenu part must be inside a GlassMenu.')
  return menu
}

/** The chosen value of a radio group. */
export const RADIO: InjectionKey<{ value: ComputedRef<string | undefined>; change: (value: string) => void }> =
  Symbol('GlassMenuRadioGroup')

import { useId, useMemo, useRef, type ReactElement, type ReactNode } from 'react'

import { GlassButton, type GlassButtonProps } from './button.tsx'
import { MenuContext, useMenu, type GlassMenuChange, type MenuFocus, type MenuState } from './menu-context.ts'
import { useRefs } from './use-glass.ts'
import { useOpenState } from './use-open.ts'

export type { GlassMenuChange, GlassMenuReason } from './menu-context.ts'

export type GlassMenuProps = {
  children?: ReactNode
  /** Whether it is open (controlled): change it from `onOpenChange`. */
  open?: boolean | undefined
  /** Whether it starts open (uncontrolled). */
  defaultOpen?: boolean | undefined
  /** It wants to open or close: the trigger, Escape, a press outside, a choice. */
  onOpenChange?: ((open: boolean, details: GlassMenuChange) => void) | undefined
  /** The dropdown menu's: lies over its button, `edge` from its edge or `center` round its middle. */
  over?: 'edge' | 'center' | undefined
}

/**
 * A menu of glass that opens against its button, after Liquid Glass UI's GlassMenu: a `popover` element in the top
 * layer, its items taking focus one at a time (the arrows, Home, End, typing a word). Open it with the trigger, `open`
 * or `defaultOpen`.
 *
 *     <GlassMenu>
 *       <GlassMenuTrigger>Edit</GlassMenuTrigger>
 *       <GlassMenuContent>
 *         <GlassMenuItem onSelect={copy}>Copy</GlassMenuItem>
 *         <GlassMenuSeparator />
 *         <GlassMenuItem destructive>Delete</GlassMenuItem>
 *       </GlassMenuContent>
 *     </GlassMenu>
 */
export function GlassMenu({ children, open, defaultOpen = false, onOpenChange, over }: GlassMenuProps): ReactElement {
  const state = useOpenState<GlassMenuChange>({ open, defaultOpen, onOpenChange })
  const id = useId()
  const trigger = useRef<HTMLElement | null>(null)
  const focus = useRef<MenuFocus>('content')
  const value = useMemo<MenuState>(
    () => ({ open: state.open, id, trigger, focus, over, change: state.change, dismiss: state.dismiss }),
    [state.open, id, over, state.change, state.dismiss],
  )
  return <MenuContext value={value}>{children}</MenuContext>
}

export type GlassMenuTriggerProps = GlassButtonProps

/** The button the menu lies against: a GlassButton, with its props. The arrow keys open it on an item. */
export function GlassMenuTrigger({ children, ref, ...props }: GlassMenuTriggerProps): ReactElement {
  const menu = useMenu()
  return (
    <GlassButton
      aria-haspopup="menu"
      aria-expanded={menu.open}
      aria-controls={menu.id}
      {...props}
      ref={useRefs(menu.trigger, ref)}
    >
      {children}
    </GlassButton>
  )
}

import type { GlassTempo } from '@skylence-ai/liquidglass'
import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react'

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
  /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a choice. */
  onOpenChange?: ((open: boolean, details: GlassMenuChange) => void) | undefined
  /** The menu lies over its button instead of beside it: `edge` from its edge, `center` round its middle. */
  over?: 'edge' | 'center' | undefined
  /** Which way a dropdown menu with `over` comes into place: down from above (`top`, the default) or up from below (`bottom`). */
  from?: 'top' | 'bottom' | undefined
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  tempo?: GlassTempo | undefined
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
export function GlassMenu({
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  over,
  from,
  tempo,
}: GlassMenuProps): ReactElement {
  const state = useOpenState<GlassMenuChange>({ open, defaultOpen, onOpenChange })
  const id = useId()
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  const triggerRef = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return null
      },
      set current(node) {
        setTrigger(node)
      },
    }),
    [],
  )
  const focus = useRef<MenuFocus>('content')
  const value = useMemo<MenuState>(
    () => ({
      open: state.open,
      id,
      trigger,
      triggerRef,
      focus,
      over,
      from,
      tempo,
      change: state.change,
      dismiss: state.dismiss,
    }),
    [state.open, id, trigger, triggerRef, over, from, tempo, state.change, state.dismiss],
  )
  return <MenuContext value={value}>{children}</MenuContext>
}

export type GlassMenuTriggerProps = GlassButtonProps & {
  /** Put the trigger on the single child element (your own button) instead of a GlassButton. */
  asChild?: boolean | undefined
}

/**
 * The button the menu lies against: a GlassButton, with its props (`asChild` puts it on your own element). The arrow
 * keys open it on an item.
 */
export function GlassMenuTrigger({ children, asChild = false, ref, ...props }: GlassMenuTriggerProps): ReactElement {
  const menu = useMenu()
  const child = asChild ? Children.only(children) : null
  const own = isValidElement<ComponentPropsWithRef<'button'>>(child) ? child : null
  const trigger = useRefs(menu.triggerRef, own === null ? ref : own.props.ref)
  const aria = { 'aria-haspopup': 'menu', 'aria-expanded': menu.open, 'aria-controls': menu.id } as const
  if (own !== null) return cloneElement(own, { ...aria, ref: trigger })
  return (
    <GlassButton {...aria} {...props} ref={trigger}>
      {children}
    </GlassButton>
  )
}

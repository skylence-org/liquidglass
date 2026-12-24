import { createDropdownMenu, createMenu } from '@skylence-ai/liquidglass'
import { splitProps, type JSX } from 'solid-js'

import { give } from './field.ts'
import { MenuContext, useMenu } from './menu-context.ts'
import { lookKeys, usePane, usePopup, type PopupContentProps, type PopupProps } from './popup.ts'
import { Trigger, type TriggerProps } from './trigger.tsx'

export type { PopupChange as GlassMenuChange, PopupReason as GlassMenuReason } from './popup.ts'

export type GlassMenuProps = PopupProps & {
  /** The menu lies over its button instead of beside it: `edge` from its edge, `center` round its middle. */
  over?: 'edge' | 'center' | undefined
  /** Which way a dropdown menu with `over` comes into place: down from above (`top`, the default) or up from below (`bottom`). */
  from?: 'top' | 'bottom' | undefined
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
export function GlassMenu(props: GlassMenuProps): JSX.Element {
  return (
    <MenuContext.Provider
      value={{ ...usePopup(props, 'menu'), focus: { at: 'content' }, over: () => props.over, from: () => props.from }}
    >
      {props.children}
    </MenuContext.Provider>
  )
}

export type GlassMenuTriggerProps = TriggerProps

/**
 * The button the menu lies against: a GlassButton, with its props (`as` makes it an element or a component of your
 * own). The arrow keys open it on an item.
 */
export function GlassMenuTrigger(props: GlassMenuTriggerProps): JSX.Element {
  const menu = useMenu()
  return (
    <Trigger
      given={props}
      marks={{ 'aria-haspopup': 'menu', 'aria-expanded': menu.open(), 'aria-controls': menu.id }}
      take={menu.take}
      leave={menu.leave}
    />
  )
}

export type GlassMenuContentProps = PopupContentProps & {
  /** An arrow at the last item goes round to the first (default true). */
  loop?: boolean | undefined
}

/** The surface both menus share; the dropdown menu is the same one under another kind, centred on its button and 12 px clear of it. */
function Surface(props: { given: GlassMenuContentProps; dropdown: boolean }): JSX.Element {
  const [look, local, rest] = splitProps(props.given, [...lookKeys, 'loop'], ['ref'])
  const menu = useMenu()
  let element: HTMLDivElement | undefined
  usePane(
    () => element,
    menu,
    () => {
      const [over, from] = [menu.over(), menu.from()]
      if (!props.dropdown) return { ...look, over, from }
      const { align = 'center', sideOffset = over === undefined ? 12 : 0 } = look
      return { ...look, over, from, align, sideOffset }
    },
    (node, options, trigger) => {
      const pane = (props.dropdown ? createDropdownMenu : createMenu)(node, {
        ...options,
        trigger,
        // The trigger's press is the owner's to answer: the core only asks, and it is remembered where focus goes.
        onToggle: (next, focus) => {
          menu.focus.at = focus
          menu.change(next, { reason: 'trigger' })
          return false
        },
        onDismiss: ({ reason }) => menu.dismiss({ reason }),
      })
      return {
        show: () => {
          pane.show(menu.focus.at)
        },
        close: () => {
          pane.close()
        },
        destroy: () => {
          pane.destroy()
        },
      }
    },
  )
  return (
    <div
      id={menu.id}
      popover="manual"
      data-glass-popup={props.dropdown ? 'dropdown-menu' : 'menu'}
      data-glass-menu=""
      data-glass-card=""
      data-glass-tempo={menu.tempo()}
      tabindex={-1}
      {...rest}
      ref={(node) => {
        element = node
        give(local.ref, node)
      }}
    />
  )
}

/**
 * The menu itself: a list of items placed against its trigger, 11rem wide at least, never a scroll box itself (the glass
 * is drawn a little past its edge). It is rendered shut and shown by the browser (the top layer) when the menu opens.
 */
export function GlassMenuContent(props: GlassMenuContentProps): JSX.Element {
  return <Surface given={props} dropdown={false} />
}

/**
 * The dropdown menu's list, centred on its button and 12 px clear of it (`over` on the GlassDropdownMenu lies it over
 * the button instead). Its children are GlassDropdownMenuItem and GlassDropdownMenuSeparator.
 */
export function GlassDropdownMenuContent(props: GlassMenuContentProps): JSX.Element {
  return <Surface given={props} dropdown />
}

import { mergeProps, splitProps, type ComponentProps, type JSX } from 'solid-js'

import { useMenu } from './menu-context.ts'

/** Items that belong together, named by a GlassMenuLabel inside. */
export function GlassMenuGroup(props: ComponentProps<'div'>): JSX.Element {
  return <div data-glass-menu-group="" {...props} />
}

/** Names the items after it. */
export function GlassMenuLabel(props: ComponentProps<'div'>): JSX.Element {
  return <div data-glass-menu-label="" {...props} />
}

/** A line between items. */
export function GlassMenuSeparator(props: ComponentProps<'div'>): JSX.Element {
  return <div data-glass-menu-separator="" {...props} />
}

/** The keys of an item, at its end (`⌘C`). */
export function GlassMenuShortcut(props: ComponentProps<'span'>): JSX.Element {
  return <span data-glass-menu-shortcut="" {...props} />
}

/** A submenu: a GlassMenuSubTrigger and a GlassMenuSubContent, inside a menu's content. */
export function GlassMenuSub(props: ComponentProps<'div'>): JSX.Element {
  return <div data-glass-menu-sub="" {...props} />
}

/** The row that opens a submenu: the pointer resting on it, or ArrowRight (ArrowLeft in right to left text). */
export function GlassMenuSubTrigger(props: ComponentProps<'button'>): JSX.Element {
  const [local, rest] = splitProps(mergeProps({ type: 'button' } as const, props), ['disabled'])
  return (
    <button
      data-glass-menu-sub-trigger=""
      data-disabled={local.disabled === true ? '' : undefined}
      aria-disabled={local.disabled === true ? true : undefined}
      {...rest}
    />
  )
}

/** The submenu: a card of the same glass beside its row. The core makes it a popup when its row opens it. */
export function GlassMenuSubContent(props: ComponentProps<'div'>): JSX.Element {
  const menu = useMenu()
  return (
    <div data-glass-menu-sub-content="" data-glass-menu="" data-glass-tempo={menu.tempo()} tabindex={-1} {...props} />
  )
}

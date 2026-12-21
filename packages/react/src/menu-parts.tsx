import type { ComponentPropsWithoutRef, ReactElement } from 'react'

import { useMenu } from './menu-context.ts'

/** Items that belong together, named by a GlassMenuLabel inside. */
export function GlassMenuGroup(props: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div data-glass-menu-group="" {...props} />
}

/** Names the items after it. */
export function GlassMenuLabel(props: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div data-glass-menu-label="" {...props} />
}

/** A line between items. */
export function GlassMenuSeparator(props: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div data-glass-menu-separator="" {...props} />
}

/** The keys of an item, at its end (`⌘C`). */
export function GlassMenuShortcut(props: ComponentPropsWithoutRef<'span'>): ReactElement {
  return <span data-glass-menu-shortcut="" {...props} />
}

/** A submenu: a GlassMenuSubTrigger and a GlassMenuSubContent, inside a menu's content. */
export function GlassMenuSub(props: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div data-glass-menu-sub="" {...props} />
}

/** The row that opens a submenu: the pointer resting on it, or ArrowRight (ArrowLeft in right to left text). */
export function GlassMenuSubTrigger({
  disabled = false,
  type = 'button',
  ...props
}: { disabled?: boolean | undefined } & ComponentPropsWithoutRef<'button'>): ReactElement {
  return (
    <button
      data-glass-menu-sub-trigger=""
      data-disabled={disabled ? '' : undefined}
      aria-disabled={disabled ? true : undefined}
      type={type}
      {...props}
    />
  )
}

/** The submenu: a card of the same glass beside its row. The core makes it a popup when its row opens it. */
export function GlassMenuSubContent(props: ComponentPropsWithoutRef<'div'>): ReactElement {
  const { tempo } = useMenu()
  return <div data-glass-menu-sub-content="" data-glass-menu="" data-glass-tempo={tempo} tabIndex={-1} {...props} />
}

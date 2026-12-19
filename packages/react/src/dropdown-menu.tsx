import type { ReactElement } from 'react'

import { MenuSurface, type GlassMenuContentProps } from './menu-content.tsx'
import { useMenu } from './menu-context.ts'

export {
  GlassMenu as GlassDropdownMenu,
  GlassMenuTrigger as GlassDropdownMenuTrigger,
  type GlassMenuChange as GlassDropdownMenuChange,
  type GlassMenuProps as GlassDropdownMenuProps,
  type GlassMenuTriggerProps as GlassDropdownMenuTriggerProps,
} from './menu.tsx'
export {
  GlassMenuItem as GlassDropdownMenuItem,
  type GlassMenuItemProps as GlassDropdownMenuItemProps,
} from './menu-items.tsx'
export { GlassMenuSeparator as GlassDropdownMenuSeparator } from './menu-parts.tsx'

export type GlassDropdownMenuContentProps = GlassMenuContentProps

/**
 * The dropdown menu's list, centred on its button and 12 px clear of it (`over` on the GlassDropdownMenu lies it over
 * the button instead). Its children are GlassDropdownMenuItem and GlassDropdownMenuSeparator.
 */
export function GlassDropdownMenuContent(props: GlassDropdownMenuContentProps): ReactElement {
  const { over } = useMenu()
  return <MenuSurface align="center" sideOffset={over === undefined ? 12 : 0} {...props} dropdown />
}

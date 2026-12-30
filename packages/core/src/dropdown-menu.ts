/*!
 * The behaviour and look of Liquid Glass UI's GlassDropdownMenu (github.com/bilalgursen/liquid-glass, ce60ac1:
 * src/components/liquid-glass/glass-dropdown-menu.tsx), on native elements where theirs is on the UI SDK's. MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

import { createMenuOf } from './menu.ts'
import type { GlassMenu, GlassMenuOptions } from './menu-types.ts'
import { morphs } from './popup-morphing.ts'
import { stretches } from './popup-stretching.ts'

export type GlassDropdownMenu = GlassMenu
export type GlassDropdownMenuOptions = GlassMenuOptions

/**
 * A menu that opens centred on its button, 12 px clear of it (`createMenu` with the dropdown's placement): a plain list of
 * items and separators. With `over` it lies over the button instead, `edge` from its edge or `center` round its middle.
 */
export function createDropdownMenu(element: HTMLElement, options: GlassDropdownMenuOptions): GlassDropdownMenu {
  const beside = options.over === undefined
  return createMenuOf(
    'dropdown-menu',
    element,
    { align: 'center', sideOffset: beside ? 12 : 0, ...options },
    { opening: beside ? stretches : morphs(options.from ?? 'top') },
  )
}

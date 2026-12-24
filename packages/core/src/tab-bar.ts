/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/**
 * A tab bar of glass: Liquid Glass UI's GlassTabBar, on its `liquid` glass. Icons over labels in one bar, whose selection
 * is a pill; pressed, it lifts into a lens that follows the pointer along the bar and settles on the tab it is let go
 * over, while the bar swells and stretches after a pointer that leaves it. Its behaviour is the tabs' (tabs-view.ts).
 * Without a backdrop, without WebGL2 and under reduced motion glass.css draws the bar and the pill, which moves to the
 * chosen tab.
 */

import { barGlass } from './tab-bar-glass.ts'
import { tabListOn, type GlassTabsOptions } from './tabs-view.ts'
import type { BackdropSource } from './webgl.ts'

export type GlassTabBarOptions = Omit<GlassTabsOptions, 'orientation' | 'size'> & {
  /**
   * What lies behind the bar: an image, a canvas or an ImageData, or a CSS selector for the DOM behind it (createGlass
   * says how, and what it costs). Left out: the bar stays on the css tier.
   */
  backdrop?: BackdropSource | string | undefined
  /** How much of the glass's own colour covers what is behind the bar, 0 to 1. Default 0.6. */
  tint?: number | undefined
  /** The backdrop changes by itself (a video on a canvas): the bar reads it again on every frame. */
  live?: boolean | undefined
}

export type GlassTabBar = {
  /** The tier drawing the bar right now: `webgl2` once the glass has drawn, else `css`. */
  readonly tier: 'css' | 'webgl2'
  /** The selected tab's value, null for none. */
  readonly value: string | null
  /** Selects the tab of this value (null: none) without calling `onValueChange`: the pill slides there. */
  select(value: string | null): void
  /** Takes the glass off: listeners and observers go, and the elements are left as they are. Safe to call twice. */
  destroy(): void
}

/**
 * Makes a tab bar of `element`, the tab list: it holds the tabs, `<button role="tab">` each with a `data-value`, an icon
 * in a `data-glass-icon` element and a label in a `data-glass-label` one. Roles, keys, panels and the value are as
 * createTabs has them. One per element: calling it again returns the bar the element has.
 */
export function createTabBar(element: HTMLElement, options: GlassTabBarOptions = {}): GlassTabBar {
  const { backdrop, tint, live, ...tabs } = options
  if (!Object.hasOwn(element.dataset, 'glass')) element.dataset['glass'] = ''
  return tabListOn(element, { ...tabs, orientation: 'horizontal' }, 'data-glass-tab-bar', (root, _vertical, onDrawn) =>
    backdrop === undefined ? null : barGlass(root, { backdrop, tint, live: live === true }, onDrawn),
  )
}

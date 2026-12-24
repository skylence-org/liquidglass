/*!
 * The behaviour of Liquid Glass UI's GlassTabs (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-tabs.tsx), from the WAI-ARIA tabs pattern. MIT License, Copyright (c) 2026 Bilal Abdullah
 * Gürşen; full notice in switch-shader.ts.
 */

/**
 * Tabs made of glass: Liquid Glass UI's GlassTabs, a track of options whose selection is a pill that
 * slides to the chosen one as a lens. The behaviour is the WAI-ARIA tabs pattern's (tabs-view.ts).
 * Until the glass has drawn, and wherever it cannot, glass.css draws the track and the selected pill
 * from the same elements (the css tier).
 */

import { acquire } from './canvas.ts'
import { TabsGlass } from './tabs-glass.ts'
import { tabListOn, type GlassTabs, type GlassTabsOptions, type MakeGlass } from './tabs-view.ts'

export type { GlassTabs, GlassTabsOptions, TabsOrientation, TabsSize } from './tabs-view.ts'

const lens: MakeGlass = (element, vertical, onDrawn) => {
  const doc = element.ownerDocument
  const win = doc.defaultView
  const renderer = win === null ? null : acquire(doc, win)
  return renderer === null ? null : new TabsGlass(element, renderer, vertical, onDrawn)
}

/**
 * Makes tabs of glass of `element`, the tab list: it holds the tabs, `<button role="tab">` each with a
 * `data-value`, and each controls a panel (`aria-controls`, the panel's id) anywhere in the document.
 * The element gets `role="tablist"`, the tabs `aria-selected`, ids and a roving `tabindex`, and the
 * panels `role="tabpanel"`, `aria-labelledby` and `hidden` unless selected; what you already wrote
 * stays. One per element: calling it again returns the tabs the element has.
 */
export function createTabs(element: HTMLElement, options: GlassTabsOptions = {}): GlassTabs {
  return tabListOn(element, options, 'data-glass-tabs', lens)
}

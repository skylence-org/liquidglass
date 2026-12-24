/*!
 * The behaviour of Liquid Glass UI's GlassTabs (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-tabs.tsx), from the WAI-ARIA tabs pattern. MIT License, Copyright (c) 2026 Bilal Abdullah
 * Gürşen; full notice in switch-shader.ts.
 */

/**
 * What tabs (tabs.ts) and a tab bar (tab-bar.ts) share: the WAI-ARIA tabs pattern on a tab list, with
 * one tab stop (roving tabindex), arrows, Home and End that move focus (and the selection, with
 * automatic activation), panels the tabs control, and a value that is the page's to own (controlled)
 * or the list's (not). Each brings the glass that shows the selection.
 */

import { disabled, set, tabsOf, valueOf } from './tabs-dom.ts'
import { isColumn } from './tabs-hit.ts'
import { moveTo, type TabsOrientation } from './tabs-keys.ts'
import { PLAIN_QUERY } from './tier.ts'

export type { TabsOrientation } from './tabs-keys.ts'

export type TabsSize = 'sm' | 'md' | 'lg'

export type GlassTabsOptions = {
  /** The selected tab's value (its `data-value`, else its `value` attribute). Left out: the one marked `aria-selected="true"`, else the first tab that can be reached. `null`: none. */
  value?: string | null | undefined
  /** The value is the page's: a tab chosen calls `onValueChange` and nothing else, until `select` says so. Default false. */
  controlled?: boolean | undefined
  /** Called with the value of a tab the user chose (not with one `select` was given). */
  onValueChange?: ((value: string) => void) | undefined
  /** `horizontal`: the arrow keys are left and right; `vertical`: up and down. Left out: the element's `aria-orientation` or `data-orientation`, else how the tabs lie (one above the other is vertical), also when that changes. */
  orientation?: TabsOrientation | undefined
  /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
  activation?: 'automatic' | 'manual' | undefined
  /** A hidden input of this name holds the value, so a form around the tabs submits it. */
  name?: string | undefined
  /** The track's size: `sm` (28 px tabs), `md` (32, the default) or `lg` (40). */
  size?: TabsSize | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: 'css' | 'webgl2' | undefined
}

export type GlassTabs = {
  /** The tier drawing these tabs right now: `webgl2` once the glass has drawn, else `css`. */
  readonly tier: 'css' | 'webgl2'
  /** The selected tab's value, null for none. */
  readonly value: string | null
  /** Selects the tab of this value (null: none) without calling `onValueChange`; a value no tab has selects none. */
  select(value: string | null): void
  /** Takes the glass off: listeners and observers go, and the elements are left as they are. Safe to call twice. */
  destroy(): void
}

/** The glass that shows a list's selection: it follows the selection (travelling there with `slide`), and turns with the list. */
export type SelectionGlass = {
  sync(slide: boolean): void
  turn(vertical: boolean): void
  destroy(): void
}

/** Makes that glass; `onDrawn` hears whether it is on screen (the tier is webgl2 then). Null where it cannot draw. */
export type MakeGlass = (
  element: HTMLElement,
  vertical: boolean,
  onDrawn: (drawn: boolean) => void,
) => SelectionGlass | null

const lists = new WeakMap<HTMLElement, GlassTabs>()
let serial = 0

/** The list on `element`: the one it has, else a new one. */
export function tabListOn(element: HTMLElement, options: GlassTabsOptions, mark: string, make: MakeGlass): GlassTabs {
  const existing = lists.get(element)
  if (existing !== undefined) return existing
  const view = new TabsView(element, options, mark, make)
  lists.set(element, view)
  return view
}

const OBSERVED = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['disabled', 'aria-disabled', 'data-value', 'value'],
}

/**
 * One tab list: its value, roles, keys and panels, and the glass that shows which is selected (`make`, null where there is
 * none). `mark` is the data attribute glass.css knows the list by.
 */
class TabsView implements GlassTabs {
  readonly #element: HTMLElement
  readonly #options: GlassTabsOptions
  #orientation: TabsOrientation
  /** Nobody says which way the tabs lie: hears the list change size, as it does when they turn. */
  readonly #lies: ResizeObserver | null
  readonly #observer: MutationObserver
  readonly #hidden: HTMLInputElement | null
  readonly #plain: MediaQueryList | undefined
  /** The element had no `mark`: it gets one, which destroy takes off. */
  readonly #marked: boolean
  readonly #mark: string
  readonly #make: MakeGlass
  #glass: SelectionGlass | null = null
  #drawn = false
  #value: string | null
  #destroyed = false

  constructor(element: HTMLElement, options: GlassTabsOptions, mark: string, make: MakeGlass) {
    this.#element = element
    this.#options = options
    this.#mark = mark
    this.#make = make
    const said =
      options.orientation ?? element.getAttribute('aria-orientation') ?? element.dataset['orientation'] ?? null
    this.#orientation = said === 'vertical' ? 'vertical' : 'horizontal'
    this.#lies = said === null ? new ResizeObserver(this.#turned) : null
    const list = tabsOf(element)
    const start = list.find((tab) => tab.getAttribute('aria-selected') === 'true') ?? list.find((tab) => !disabled(tab))
    this.#value = options.value === undefined ? (start === undefined ? null : valueOf(start)) : options.value
    if (options.name === undefined) this.#hidden = null
    else {
      this.#hidden = element.ownerDocument.createElement('input')
      this.#hidden.type = 'hidden'
      this.#hidden.name = options.name
      element.append(this.#hidden)
    }
    this.#marked = !element.hasAttribute(mark)
    if (this.#marked) element.setAttribute(mark, '')
    if (options.size !== undefined) set(element, 'data-glass-size', options.size)
    element.addEventListener('click', this.#click)
    element.addEventListener('keydown', this.#key)
    this.#observer = new MutationObserver(this.#observed)
    if (this.#lies !== null) this.#orientation = this.#lie()
    this.#lies?.observe(element)
    this.#apply()
    this.#plain = element.ownerDocument.defaultView?.matchMedia(PLAIN_QUERY)
    this.#plain?.addEventListener('change', this.#update)
    this.#update()
  }

  get tier(): 'css' | 'webgl2' {
    return this.#drawn ? 'webgl2' : 'css'
  }

  get value(): string | null {
    return this.#value
  }

  select(value: string | null): void {
    if (this.#destroyed) return
    this.#value = value
    this.#apply()
    this.#glass?.sync(true)
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    lists.delete(this.#element)
    this.#plain?.removeEventListener('change', this.#update)
    this.#stop()
    delete this.#element.dataset['glassTier']
    if (this.#marked) this.#element.removeAttribute(this.#mark)
    this.#observer.disconnect()
    this.#lies?.disconnect()
    // (What was read off the layout is not the element's own word: the next tabs made of it read it again.)
    if (this.#lies !== null) this.#element.removeAttribute('aria-orientation')
    this.#element.removeEventListener('click', this.#click)
    this.#element.removeEventListener('keydown', this.#key)
    this.#hidden?.remove()
  }

  /** The user chose `value`: it is selected, unless the page owns the value, and `onValueChange` hears it. */
  #choose(value: string): void {
    if (value === this.#value) return
    if (this.#options.controlled !== true) {
      this.#value = value
      this.#apply()
      this.#glass?.sync(true)
    }
    this.#options.onValueChange?.(value)
  }

  /** The tabs changed under the observer: the lens follows without travelling. */
  readonly #observed = (): void => {
    this.#apply()
    this.#glass?.sync(false)
  }

  /** Which way the tabs lie on the page. */
  #lie(): TabsOrientation {
    const spots = tabsOf(this.#element).map((tab) => {
      const { x, y, width: w, height: h } = tab.getBoundingClientRect()
      return { x: x + w / 2, y: y + h / 2, w, h }
    })
    return isColumn(spots) ? 'vertical' : 'horizontal'
  }

  readonly #turned = (): void => {
    const lie = this.#lie()
    if (lie === this.#orientation) return
    this.#orientation = lie
    this.#glass?.turn(lie === 'vertical')
    this.#apply()
  }

  /** Starts or stops the glass, as the tier allows (reduced transparency, more contrast and forced colours take it off). */
  readonly #update = (): void => {
    if (this.#destroyed) return
    const wanted = this.#options.tier !== 'css' && this.#plain?.matches !== true
    if (wanted && this.#glass === null) this.#start()
    if (!wanted) this.#stop()
    this.#element.dataset['glassTier'] = this.tier
  }

  #start(): void {
    this.#glass = this.#make(this.#element, this.#orientation === 'vertical', (drawn) => {
      this.#drawn = drawn
      this.#element.dataset['glassTier'] = this.tier
    })
  }

  #stop(): void {
    this.#glass?.destroy()
    this.#glass = null
    this.#drawn = false
  }

  /** Writes what the pattern asks of the elements, from the value. Idempotent. */
  readonly #apply = (): void => {
    if (this.#destroyed) return
    this.#observer.disconnect()
    const element = this.#element
    if (!element.hasAttribute('role')) element.setAttribute('role', 'tablist')
    set(element, 'aria-orientation', this.#orientation)
    // (glass.css lays a list of this mark out as a column: one that lies so by itself would never turn back.)
    if (this.#lies === null) set(element, 'data-orientation', this.#orientation)
    const list = tabsOf(element)
    const selected = list.find((tab) => valueOf(tab) === this.#value)
    // With none selected the first tab that can be reached is the one tab stop.
    const stop = selected ?? list.find((tab) => !disabled(tab))
    const root = element.getRootNode()
    for (const tab of list) {
      if (tab.id === '') tab.id = `glass-tab-${++serial}`
      const on = tab === selected
      set(tab, 'aria-selected', String(on))
      set(tab, 'tabindex', tab === stop ? '0' : '-1')
      const panel = tab.getAttribute('aria-controls')
      const found =
        panel !== null && (root instanceof Document || root instanceof ShadowRoot)
          ? root.querySelector<HTMLElement>(`#${CSS.escape(panel)}`)
          : null
      if (found === null) continue
      if (!found.hasAttribute('role')) found.setAttribute('role', 'tabpanel')
      if (!found.hasAttribute('aria-labelledby')) found.setAttribute('aria-labelledby', tab.id)
      if (!found.hasAttribute('tabindex')) found.setAttribute('tabindex', '0')
      found.hidden = !on
    }
    if (this.#hidden !== null) this.#hidden.value = this.#value ?? ''
    this.#observer.observe(element, OBSERVED)
  }

  readonly #click = (event: MouseEvent): void => {
    const tab = event.target instanceof Element ? event.target.closest<HTMLElement>('[role="tab"]') : null
    if (tab === null || !this.#element.contains(tab) || disabled(tab)) return
    this.#choose(valueOf(tab))
  }

  readonly #key = (event: KeyboardEvent): void => {
    const tab = event.target instanceof Element ? event.target.closest<HTMLElement>('[role="tab"]') : null
    if (tab === null || event.altKey || event.ctrlKey || event.metaKey) return
    const list = tabsOf(this.#element)
    const rtl = getComputedStyle(this.#element).direction === 'rtl'
    const to = moveTo(
      event.key,
      list.indexOf(tab),
      list.map((t) => !disabled(t)),
      this.#orientation,
      rtl,
    )
    const next = to === null ? undefined : list[to]
    if (next !== undefined) {
      event.preventDefault()
      next.focus()
      if (this.#options.activation !== 'manual') this.#choose(valueOf(next))
    } else if ((event.key === 'Enter' || event.key === ' ') && !(tab instanceof HTMLButtonElement) && !disabled(tab)) {
      // A button is clicked by these keys; any other element is told so.
      event.preventDefault()
      this.#choose(valueOf(tab))
    }
  }
}

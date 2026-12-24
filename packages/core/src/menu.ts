/*!
 * The behaviour and look of Liquid Glass UI's GlassMenu (github.com/bilalgursen/liquid-glass, ce60ac1:
 * src/components/liquid-glass/glass-menu.tsx), on native elements where theirs is on the UI SDK's. MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * A menu of glass that opens against its button: a `popover="manual"` element in the top layer (popup.ts) whose items
 * (menu-items.ts: actions, checkboxes, radios, groups, separators, submenus) take focus one at a time (the arrows, Home
 * and End, typing a word). Escape closes it and sends focus back to the button; Tab leaves it; a press outside closes it.
 * The markup is yours (the README lists its parts); roles are written where you left them out.
 */

import { itemsOf, enabledItems, isDisabled, kindOf, labelOf, menuOf, select } from './menu-items.ts'
import { markMenu, unmarkMenu } from './menu-marks.ts'
import { matchLabel, stepTo, Typeahead } from './menu-nav.ts'
import type { GlassMenu, GlassMenuOptions } from './menu-types.ts'
import { ensureId, Popup, setAttribute, type PopupOptions } from './popup.ts'
import { grows } from './popup-growing.ts'
import type { GlassTier } from './tier.ts'

export type { GlassMenu, GlassMenuOptions } from './menu-types.ts'

const menus = new WeakMap<HTMLElement, GlassMenu>()
/** How long the pointer rests on a submenu's row before it opens, ms. */
const SUB_DELAY = 120
/** How a menu comes out of its button. */
type Out = Pick<PopupOptions, 'cover' | 'opening'>

/** Makes a glass menu of `element`. One per element: calling it again returns the menu the element has. */
export function createMenu(element: HTMLElement, options: GlassMenuOptions): GlassMenu {
  // It grows out of its button, as the original's does.
  return createMenuOf('menu', element, options, { cover: true, opening: grows })
}

/** Makes a menu as `createMenu` does, for a popup of its own `kind` (the dropdown menu is one). */
export function createMenuOf(kind: string, element: HTMLElement, options: GlassMenuOptions, out: Out): GlassMenu {
  const existing = menus.get(element)
  if (existing !== undefined) return existing
  const view = new MenuView(element, options, null, kind, out)
  menus.set(element, view)
  return view
}

class MenuView implements GlassMenu {
  readonly #element: HTMLElement
  readonly #options: GlassMenuOptions
  readonly #popup: Popup
  readonly #parent: MenuView | null
  readonly #restore: (() => void)[] = []
  readonly #offs: (() => void)[] = []
  readonly #subs = new Map<HTMLElement, MenuView>()
  readonly #typed = new Typeahead()
  #focus: 'first' | 'last' | 'content' = 'content'
  #timer = 0
  #destroyed = false

  constructor(element: HTMLElement, options: GlassMenuOptions, parent: MenuView | null, kind: string, out: Out) {
    this.#element = element
    this.#options = options
    this.#parent = parent
    this.#popup = new Popup(element, kind, {
      align: 'start',
      ...options,
      ...out,
      onHidden: this.#hidden,
      initialFocus: this.#initial,
    })
    this.#mark()
    this.#listen()
  }

  get open(): boolean {
    return this.#popup.open
  }

  get tier(): GlassTier {
    return this.#popup.tier
  }

  show(focus: 'first' | 'last' | 'content' = 'content'): void {
    if (this.#destroyed || this.#popup.open) return
    this.#focus = focus
    markMenu(this.#element)
    this.#popup.show()
    this.#options.trigger.setAttribute('aria-expanded', 'true')
  }

  close(): void {
    this.#popup.hide()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    window.clearTimeout(this.#timer)
    for (const sub of this.#subs.values()) sub.destroy()
    this.#popup.destroy()
    for (const off of this.#offs) off()
    for (const restore of this.#restore.toReversed()) restore()
    menus.delete(this.#element)
    unmarkMenu(this.#element, () => menus.has(this.#element))
  }

  /** It has closed, whoever closed it: its submenus go with it. */
  readonly #hidden = (): void => {
    window.clearTimeout(this.#timer)
    for (const sub of this.#subs.values()) sub.close()
    this.#typed.reset()
    this.#options.trigger.setAttribute('aria-expanded', 'false')
    this.#options.onHidden?.()
  }

  readonly #initial = (): HTMLElement => {
    const items = enabledItems(this.#element)
    if (this.#focus === 'first') return items[0] ?? this.#element
    if (this.#focus === 'last') return items.at(-1) ?? this.#element
    return this.#element
  }

  /** The menu a whole tree of submenus closes from. */
  get #root(): MenuView {
    return this.#parent === null ? this : this.#parent.#root
  }

  #mark(): void {
    const { trigger } = this.#options
    const id = ensureId(this.#element, 'menu', this.#restore)
    // Named by its button, as the APG menu button pattern has it, unless the page gave it a name.
    const named = this.#element.hasAttribute('aria-label') || this.#element.hasAttribute('aria-labelledby')
    if (!named)
      this.#restore.push(
        setAttribute(this.#element, 'aria-labelledby', ensureId(trigger, 'menu-trigger', this.#restore)),
      )
    this.#restore.push(
      setAttribute(this.#element, 'data-glass-menu', ''),
      setAttribute(trigger, 'aria-haspopup', 'menu'),
      setAttribute(trigger, 'aria-expanded', 'false'),
      setAttribute(trigger, 'aria-controls', id),
    )
  }

  /** Whether the text runs right to left, which turns the arrows that open and close a submenu round. */
  get #rtl(): boolean {
    return getComputedStyle(this.#element).direction === 'rtl'
  }

  #listen(): void {
    const element = this.#element
    const { trigger } = this.#options
    const on = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement,
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
    ): void => {
      target.addEventListener(type, handler)
      this.#offs.push(() => {
        target.removeEventListener(type, handler)
      })
    }
    // A submenu's row is a row of its parent: the parent hears its key and its press, and the row only hears the pointer rest.
    if (this.#parent === null) {
      on(trigger, 'click', this.#triggerClick)
      on(trigger, 'keydown', this.#triggerKey)
    }
    on(element, 'keydown', this.#keydown)
    on(element, 'click', this.#click)
    on(element, 'pointermove', this.#pointermove)
    on(element, 'focusin', this.#highlight)
    on(element, 'focusout', this.#unhighlight)
  }

  readonly #triggerClick = (event: MouseEvent): void => {
    if (event.defaultPrevented) return
    const next = !this.#popup.open
    // A click with no pointer behind it is a key (Enter or Space on the button): the first item takes focus.
    const focus = event.detail === 0 ? 'first' : 'content'
    if (this.#options.onToggle?.(next, focus) === false) return
    if (next) this.show(focus)
    else this.#popup.dismiss('close')
  }

  /** The arrow keys open the menu from its button, on the first item or the last. */
  readonly #triggerKey = (event: KeyboardEvent): void => {
    if (this.#popup.open || event.defaultPrevented) return
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const focus = event.key === 'ArrowUp' ? 'last' : 'first'
    if (this.#options.onToggle?.(true, focus) === false) return
    this.show(focus)
  }

  /** A submenu opens when the pointer rests on its row. */
  #armHover(): void {
    window.clearTimeout(this.#timer)
    if (this.#popup.open) return
    this.#timer = window.setTimeout(() => {
      if (!this.#popup.open && this.#options.onToggle?.(true, 'content') !== false) this.show('content')
    }, SUB_DELAY)
  }

  /** The submenu of a row that opens one: made the first time it is wanted. */
  #subOf(row: HTMLElement): MenuView | null {
    const known = this.#subs.get(row)
    if (known !== undefined) return known
    const content = row.parentElement?.querySelector<HTMLElement>('[data-glass-menu-sub-content]') ?? null
    if (content === null) return null
    const side = this.#rtl ? 'left' : 'right'
    // (It looks as its parent does, and answers to it: the callbacks are the root's.)
    const options = { ...this.#popup.look, trigger: row, side, sideOffset: 14, alignOffset: -6 } as const
    // (It leaves the row it opens from in view.)
    const sub = new MenuView(content, options, this, 'menu', { cover: false })
    this.#subs.set(row, sub)
    return sub
  }

  #itemAt(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) return null
    const item = itemsOf(this.#element).find((candidate) => candidate.contains(target))
    return item ?? null
  }

  readonly #keydown = (event: KeyboardEvent): void => {
    const { target } = event
    if (!(target instanceof Element) || menuOf(target) !== this.#element || event.defaultPrevented) return
    const items = enabledItems(this.#element)
    const current = items.findIndex((item) => item.contains(target))
    const moved = stepTo(event.key, current, items.length, this.#options.loop !== false)
    if (moved >= 0) {
      event.preventDefault()
      items[moved]?.focus()
    } else this.#keyOther(event, items, current)
  }

  #keyOther(event: KeyboardEvent, items: HTMLElement[], current: number): void {
    const item = items[current]
    const [forward, back] = this.#rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft']
    if (event.key === 'Tab') this.#root.#popup.dismiss('outside')
    else if (event.key === back && this.#parent !== null) {
      event.preventDefault()
      this.#popup.dismiss('close')
    } else if (item !== undefined && (event.key === forward || event.key === 'Enter' || event.key === ' ')) {
      if (kindOf(item) === 'sub') this.#openSub(event, item)
      else if (event.key !== forward) this.#activate(event, item)
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const query = this.#typed.push(event.key, event.timeStamp)
      items[
        matchLabel(
          items.map((candidate) => labelOf(candidate)),
          current,
          query,
        )
      ]?.focus()
    }
  }

  #openSub(event: Event, row: HTMLElement): void {
    event.preventDefault()
    this.#subOf(row)?.show('first')
  }

  #activate(event: Event, item: HTMLElement): void {
    event.preventDefault()
    if (isDisabled(item)) return
    if (kindOf(item) === 'sub') this.#openSub(event, item)
    else if (select(item)) this.#root.#popup.dismiss('close')
  }

  readonly #click = (event: MouseEvent): void => {
    const item = this.#itemAt(event.target)
    if (item !== null && !event.defaultPrevented) this.#activate(event, item)
  }

  /** The row under the pointer takes focus, and a submenu the pointer has left for another row closes. */
  readonly #pointermove = (event: PointerEvent): void => {
    const item = this.#itemAt(event.target)
    if (item === null || isDisabled(item)) return
    if (item !== this.#element.ownerDocument.activeElement) item.focus({ preventScroll: true })
    for (const [row, sub] of this.#subs) if (row !== item) sub.#leave()
    const sub = kindOf(item) === 'sub' ? this.#subOf(item) : null
    if (sub !== null) sub.#armHover()
  }

  /** The pointer has gone to another row: no longer about to open, and closed. */
  #leave(): void {
    window.clearTimeout(this.#timer)
    this.close()
  }

  readonly #highlight = (event: FocusEvent): void => {
    const item = this.#itemAt(event.target)
    if (item !== null) item.dataset['highlighted'] = ''
  }

  readonly #unhighlight = (event: FocusEvent): void => {
    const item = this.#itemAt(event.target)
    if (item !== null) delete item.dataset['highlighted']
  }
}

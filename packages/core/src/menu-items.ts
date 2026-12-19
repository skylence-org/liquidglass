/** The parts of a menu and what pressing one does: found, given their roles, and selected. */

/** What a press on an item says, on the item (a bubbling `CustomEvent`). Prevent its default to answer it yourself. */
export const MENU_SELECT = 'glass-menu-select'

export type ItemKind = 'item' | 'checkbox' | 'radio' | 'sub'

const KIND_NAMES: ReadonlySet<string> = new Set(['item', 'checkbox', 'radio', 'sub'])

export type MenuSelection = {
  kind: ItemKind
  /** The item's `data-value`, or ''. */
  value: string
  /** What a checkbox or a radio will be: the opposite of what it is, or on. Always false for the others. */
  checked: boolean
}

const KINDS: readonly [ItemKind, string, string][] = [
  ['item', '[data-glass-menu-item]', 'menuitem'],
  ['checkbox', '[data-glass-menu-checkbox-item]', 'menuitemcheckbox'],
  ['radio', '[data-glass-menu-radio-item]', 'menuitemradio'],
  ['sub', '[data-glass-menu-sub-trigger]', 'menuitem'],
]
const ITEMS = KINDS.map(([, selector]) => selector).join(',')

function isSelection(detail: unknown): detail is MenuSelection {
  if (typeof detail !== 'object' || detail === null) return false
  return 'kind' in detail && typeof detail.kind === 'string' && KIND_NAMES.has(detail.kind)
}

function isSelect(event: Event): event is CustomEvent<MenuSelection> {
  return event instanceof CustomEvent && isSelection(event.detail)
}

/** Hears the presses on `target` and what is inside it (an item's own, with `own`). Returns what stops listening. */
export function listenSelect(
  target: HTMLElement,
  handler: (event: CustomEvent<MenuSelection>) => void,
  own = false,
): () => void {
  const listener = (event: Event): void => {
    if (isSelect(event) && (!own || event.target === target)) handler(event)
  }
  target.addEventListener(MENU_SELECT, listener)
  return () => {
    target.removeEventListener(MENU_SELECT, listener)
  }
}

/** The menu an element belongs to: the nearest one, so a submenu's items are not its parent's (a submenu's content counts as one before it is made). */
export function menuOf(node: Element): HTMLElement | null {
  return node.closest<HTMLElement>('[data-glass-menu], [data-glass-menu-sub-content]')
}

/** The items of `menu` (not of a menu inside it), in order, disabled ones too. */
export function itemsOf(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>(ITEMS)].filter((item) => menuOf(item) === menu)
}

export function kindOf(item: Element): ItemKind {
  return KINDS.find(([, selector]) => item.matches(selector))?.[0] ?? 'item'
}

export function isDisabled(item: HTMLElement): boolean {
  return item.getAttribute('aria-disabled') === 'true' || Object.hasOwn(item.dataset, 'disabled')
}

/** The items that can take focus. */
export function enabledItems(menu: HTMLElement): HTMLElement[] {
  return itemsOf(menu).filter((item) => !isDisabled(item))
}

/** What typing finds an item by: its words. */
export function labelOf(item: HTMLElement): string {
  return (item.textContent ?? '').replaceAll(/\s+/gu, ' ').trim()
}

/** Writes an attribute the page left out, and says how to take it off again. */
function setMissing(undo: (() => void)[], node: Element, name: string, value: string): void {
  if (node.hasAttribute(name)) return
  node.setAttribute(name, value)
  undo.push(() => {
    node.removeAttribute(name)
  })
}

/**
 * The roles a screen reader needs, written where the markup did not: what the page wrote stays. Returns what takes
 * what it wrote off again (run it once; marking twice writes only what is still missing).
 */
export function markMenu(menu: HTMLElement): () => void {
  const undo: (() => void)[] = []
  setMissing(undo, menu, 'role', 'menu')
  setMissing(undo, menu, 'aria-orientation', 'vertical')
  for (const item of itemsOf(menu)) {
    const kind = kindOf(item)
    setMissing(undo, item, 'role', KINDS.find(([name]) => name === kind)?.[2] ?? 'menuitem')
    setMissing(undo, item, 'tabindex', '-1')
    if (kind === 'checkbox' || kind === 'radio') setMissing(undo, item, 'aria-checked', 'false')
    if (kind === 'sub') setMissing(undo, item, 'aria-haspopup', 'menu')
    if (isDisabled(item)) setMissing(undo, item, 'aria-disabled', 'true')
  }
  for (const group of menu.querySelectorAll('[data-glass-menu-group], [data-glass-menu-radio-group]'))
    if (menuOf(group) === menu) setMissing(undo, group, 'role', 'group')
  for (const separator of menu.querySelectorAll('[data-glass-menu-separator]'))
    if (menuOf(separator) === menu) setMissing(undo, separator, 'role', 'separator')
  return () => {
    for (const off of undo.toReversed()) off()
  }
}

/** Writes a checkbox's or a radio's state on it, and takes the other radios of its group off. */
function setChecked(item: HTMLElement, kind: ItemKind, checked: boolean): void {
  item.setAttribute('aria-checked', String(checked))
  item.dataset['state'] = checked ? 'checked' : 'unchecked'
  if (kind !== 'radio' || !checked) return
  const group = item.closest('[data-glass-menu-radio-group]') ?? menuOf(item)
  for (const other of group?.querySelectorAll<HTMLElement>('[data-glass-menu-radio-item]') ?? [])
    if (other !== item && menuOf(other) === menuOf(item)) setChecked(other, 'radio', false)
}

/**
 * A press on an item: it says so (`MENU_SELECT` on the item) and, unless that was answered by `preventDefault()`, a
 * checkbox flips and a radio is chosen. True when the menu should close: an action does, a checkbox or a radio only
 * with `data-close-on-select`, and none that was prevented.
 */
export function select(item: HTMLElement): boolean {
  const kind = kindOf(item)
  const checked = kind === 'radio' || (kind === 'checkbox' && item.getAttribute('aria-checked') !== 'true')
  const detail: MenuSelection = { kind, value: item.dataset['value'] ?? '', checked }
  const event = new CustomEvent<MenuSelection>(MENU_SELECT, { detail, bubbles: true, cancelable: true })
  if (!item.dispatchEvent(event)) return false
  if (kind === 'checkbox' || kind === 'radio') setChecked(item, kind, checked)
  return kind === 'item' || Object.hasOwn(item.dataset, 'closeOnSelect')
}

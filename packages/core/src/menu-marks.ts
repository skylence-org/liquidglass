/** What a menu writes on its markup for a screen reader and the keyboard, and takes off again. */

import { isDisabled, itemsOf, kindOf, menuOf, roleOf } from './menu-items.ts'

/** What was written on an element for a menu: the menu, and the attributes. */
const written = new WeakMap<Element, { menu: HTMLElement; names: string[] }>()

/** Writes an attribute the page left out, and notes it for `unmarkMenu`. */
function setMissing(menu: HTMLElement, node: Element, name: string, value: string): void {
  if (node.hasAttribute(name)) return
  node.setAttribute(name, value)
  const mark = written.get(node)
  if (mark?.menu === menu) mark.names.push(name)
  else written.set(node, { menu, names: [name] })
}

/**
 * Takes off what `markMenu` wrote for this menu. Not from under focus: an item that loses its tabindex loses focus (in
 * Chromium), and a menu made `again` in this task (a new look) keeps it. So that waits for the end of the task, when
 * focus has gone back if none was made.
 */
export function unmarkMenu(menu: HTMLElement, again: () => boolean): void {
  if (menu.contains(menu.ownerDocument.activeElement))
    queueMicrotask(() => {
      if (!again()) takeOff(menu)
    })
  else takeOff(menu)
}

function takeOff(menu: HTMLElement): void {
  for (const node of [menu, ...menu.querySelectorAll('*')]) {
    const mark = written.get(node)
    if (mark?.menu !== menu) continue
    for (const name of mark.names) node.removeAttribute(name)
    written.delete(node)
  }
}

/**
 * The roles a screen reader needs, written where the markup did not: what the page wrote stays. Marking twice writes
 * only what is still missing; `unmarkMenu` takes all of it off again.
 */
export function markMenu(menu: HTMLElement): void {
  setMissing(menu, menu, 'role', 'menu')
  setMissing(menu, menu, 'aria-orientation', 'vertical')
  for (const item of itemsOf(menu)) {
    const kind = kindOf(item)
    setMissing(menu, item, 'role', roleOf(kind))
    setMissing(menu, item, 'tabindex', '-1')
    if (kind === 'checkbox' || kind === 'radio') setMissing(menu, item, 'aria-checked', 'false')
    if (kind === 'sub') setMissing(menu, item, 'aria-haspopup', 'menu')
    if (isDisabled(item)) setMissing(menu, item, 'aria-disabled', 'true')
  }
  for (const group of menu.querySelectorAll('[data-glass-menu-group], [data-glass-menu-radio-group]'))
    if (menuOf(group) === menu) setMissing(menu, group, 'role', 'group')
  for (const separator of menu.querySelectorAll('[data-glass-menu-separator]'))
    if (menuOf(separator) === menu) setMissing(menu, separator, 'role', 'separator')
}

/*!
 * The behaviour of Liquid Glass UI's GlassButtonGroup (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-button-group.tsx), which that file takes from UI SDK's toolbar. MIT License, Copyright (c)
 * 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts. The selection follows Zag.js's
 * toggle group (MIT) and the browser's own radio group.
 */

/**
 * What a button group does to the page's elements, and how it puts them back: the attributes it
 * sets (roles, tabindex, aria-*, data-state) are recorded the first time with what the element had,
 * so `restore` leaves the markup as it was found.
 */

/** What a group's items are: its buttons and links, and whatever you mark `data-glass-item`. */
const ITEM = 'button, a[href], [data-glass-item]'

/** The items of a group, in document order (text that is not a control, `data-glass-text`, is not one). */
export function itemsOf(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(ITEM)].filter((item) => item.closest('[data-glass-text]') === null)
}

/** Whether the browser keeps an item out of the tab order and the keys: a disabled button, or one in a disabled fieldset. */
export const unusable = (item: HTMLElement): boolean => item.matches(':disabled')

/** An item's value: its `data-value`, else its `value` attribute, else its place among the items. */
export function valueOf(item: HTMLElement, index: number): string {
  return item.dataset['value'] ?? item.getAttribute('value') ?? String(index)
}

export type Marks = {
  /** Sets an attribute (null takes it off), remembering what was there. */
  put(element: Element, name: string, value: string | null): void
  /** Puts every attribute set so far back. */
  restore(): void
}

export function marks(): Marks {
  const was = new Map<Element, Map<string, string | null>>()
  return {
    put(element, name, value) {
      let seen = was.get(element)
      if (seen === undefined) {
        seen = new Map()
        was.set(element, seen)
      }
      if (!seen.has(name)) seen.set(name, element.getAttribute(name))
      if (value === null) element.removeAttribute(name)
      else if (element.getAttribute(name) !== value) element.setAttribute(name, value)
    },
    restore() {
      for (const [element, seen] of was) {
        for (const [name, before] of seen) {
          if (before === null) element.removeAttribute(name)
          else element.setAttribute(name, before)
        }
      }
      was.clear()
    },
  }
}

/** The key that moves forward and the one that moves back along an orientation (the inline direction follows the text's). */
export function keysOf(vertical: boolean, rtl: boolean): { next: string; previous: string } {
  if (vertical) return { next: 'ArrowDown', previous: 'ArrowUp' }
  return rtl ? { next: 'ArrowLeft', previous: 'ArrowRight' } : { next: 'ArrowRight', previous: 'ArrowLeft' }
}

/** Where a key takes the focus among `count` usable items from `at`: the index, or -1 where it does not move. */
export function stepTo(
  key: string,
  keys: { next: string; previous: string },
  at: number,
  count: number,
  loop: boolean,
): number {
  if (count === 0) return -1
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  const by = key === keys.next ? 1 : key === keys.previous ? -1 : 0
  if (by === 0) return -1
  const to = at + by
  if (to >= 0 && to < count) return to
  return loop ? (to + count) % count : at
}

/*!
 * The motion below is Liquid Glass UI's GlassAccordion's (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-accordion.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/** What the accordion's drivers read of the markup (accordion.ts describes it). */

export const ITEM = '[data-glass-accordion-item]'

/** Whether the element carries the data attribute `key` (`open`, `disabled`). */
export const has = (el: Element & { dataset: DOMStringMap }, key: string): boolean => Object.hasOwn(el.dataset, key)

/** The `name` part of an item (`heading`, `trigger`, `panel`): a child of it, or of its clip. */
export function part(item: HTMLElement, name: string): HTMLElement | null {
  return item.querySelector<HTMLElement>(
    `:scope > [data-glass-accordion-${name}], :scope > [data-glass-accordion-clip] > [data-glass-accordion-${name}], :scope > [data-glass-accordion-clip] > [data-glass-accordion-heading] > [data-glass-accordion-${name}], :scope > [data-glass-accordion-heading] > [data-glass-accordion-${name}]`,
  )
}

export const px = (value: number): string => `${value.toFixed(2)}px`

export const same = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i])

/** Where the arrow keys, Home and End take focus from the trigger `at` of `count` (they wrap), if they do. */
export function jump(key: string, at: number, count: number): number | undefined {
  if (at === -1 || count === 0) return undefined
  if (key === 'ArrowDown') return (at + 1) % count
  if (key === 'ArrowUp') return (at - 1 + count) % count
  if (key === 'Home') return 0
  return key === 'End' ? count - 1 : undefined
}

/** Writes the state on one item: open and closed on it, its button and its region, and ids that tie the two (`id` names them). */
export function writeItem(item: HTMLElement, open: boolean, id: string, card: boolean): void {
  const trigger = part(item, 'trigger')
  const panel = part(item, 'panel')
  item.toggleAttribute('data-open', open)
  item.toggleAttribute('data-closed', !open)
  panel?.toggleAttribute('data-open', open)
  panel?.toggleAttribute('data-closed', !open)
  if (trigger === null) return
  trigger.setAttribute('aria-expanded', String(open))
  if (has(item, 'disabled') && trigger instanceof HTMLButtonElement) trigger.disabled = true
  trigger.id ||= `${id}-trigger`
  if (panel === null) return
  panel.id ||= `${id}-panel`
  panel.setAttribute('role', 'region')
  // A card takes focus as it opens.
  if (card && !panel.hasAttribute('tabindex')) panel.tabIndex = -1
  panel.setAttribute('aria-labelledby', trigger.id)
  trigger.setAttribute('aria-controls', panel.id)
}

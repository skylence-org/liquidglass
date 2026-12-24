/** The tabs of a tab list in the page: which they are, their values, and whether they can be chosen. */

/** The tabs of a list, in order. */
export const tabsOf = (element: HTMLElement): HTMLElement[] => [
  ...element.querySelectorAll<HTMLElement>('[role="tab"]'),
]
export const valueOf = (tab: HTMLElement): string => tab.dataset['value'] ?? tab.getAttribute('value') ?? ''
export const disabled = (tab: Element): boolean =>
  tab.hasAttribute('disabled') || tab.getAttribute('aria-disabled') === 'true'

/** Sets an attribute only where it differs: what is written is seen by the observer, and must not call it again. */
export function set(element: Element, name: string, value: string): void {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value)
}

/** The place of the selected tab, -1 where none is. */
export const chosenOf = (element: HTMLElement): number =>
  tabsOf(element).findIndex((tab) => tab.getAttribute('aria-selected') === 'true')

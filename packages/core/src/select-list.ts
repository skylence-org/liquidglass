/** The list of a select: its rows, built from the native `<option>`s each time it opens. */

import { ensureId, freshId, setAttribute } from './popup.ts'
import { piecesOf } from './select-match.ts'

export const ROW = '[data-glass-select-option]'

/** What an option shows (and is found by typing): its label, else its text. */
export function optionLabel(option: HTMLOptionElement): string {
  return option.label.replaceAll(/\s+/gu, ' ').trim()
}

/** Whether an element is `hidden` (the DOM types it as a boolean or `'until-found'`). */
function isHidden(element: HTMLElement): boolean {
  return element.hidden !== false
}

/** Whether an option can be chosen by typing: not disabled (nor in a disabled group) and not hidden (the placeholder). */
export function chooseable(option: HTMLOptionElement): boolean {
  return (
    !option.matches(':disabled') &&
    !isHidden(option) &&
    !(option.parentElement instanceof HTMLOptGroupElement && isHidden(option.parentElement))
  )
}

/** The `<option>` a row stands for. */
export type Rows = WeakMap<HTMLElement, HTMLOptionElement>

function rowOf(option: HTMLOptionElement, disabled: boolean, rows: Rows, place: number): HTMLElement {
  const row = option.ownerDocument.createElement('div')
  row.setAttribute('role', 'option')
  row.dataset['glassSelectOption'] = ''
  row.dataset['value'] = option.value
  row.tabIndex = -1
  row.setAttribute('aria-selected', String(option.selected))
  row.dataset['state'] = option.selected ? 'checked' : 'unchecked'
  if (disabled) {
    row.setAttribute('aria-disabled', 'true')
    row.dataset['disabled'] = ''
  }
  row.textContent = optionLabel(option)
  row.style.setProperty('--glass-i', String(place))
  rows.set(row, option)
  return row
}

/** Makes a row one of a list with a search field: it never has focus, and the letters of it that match stand out. */
function searched(row: HTMLElement, option: HTMLOptionElement, list: HTMLElement, typed: string): void {
  row.id = `${list.id}-${option.index}`
  row.removeAttribute('tabindex')
  const text = row.ownerDocument.createElement('span')
  text.dataset['glassSelectText'] = ''
  for (const piece of piecesOf(optionLabel(option), typed) ?? [{ text: optionLabel(option), match: true }]) {
    if (piece.match) text.append(piece.text)
    else {
      const rest = row.ownerDocument.createElement('span')
      rest.dataset['glassSelectRest'] = ''
      rest.textContent = piece.text
      text.append(rest)
    }
  }
  row.replaceChildren(text)
}

/**
 * Fills `list` with a row for each option of `select` (grouped as its `<optgroup>`s are) and returns the rows in order.
 * A `hidden` option has none, as in a native list: a placeholder (`<option value="" disabled hidden>`) is shown by the
 * button, never listed. Each row carries its place (`--glass-i`), which the list's arrival goes by (glass.css); a group's
 * name comes with its first option. `typed`: what is in the search field, for a list that has one (which comes first, so
 * the options are a place later): only the options it finds in their label or their group's name are listed.
 */
export function buildRows(select: HTMLSelectElement, list: HTMLElement, rows: Rows, typed?: string): HTMLElement[] {
  const made: HTMLElement[] = []
  const first = typed === undefined ? 0 : 1
  const listed = (option: HTMLOptionElement, group = ''): boolean =>
    !isHidden(option) &&
    (typed === undefined ||
      typed === '' ||
      piecesOf(optionLabel(option), typed) !== null ||
      piecesOf(group, typed) !== null)
  const add = (option: HTMLOptionElement, disabled: boolean): HTMLElement => {
    const row = rowOf(option, disabled, rows, first + made.length)
    if (typed !== undefined) searched(row, option, list, typed)
    made.push(row)
    return row
  }
  const nodes: HTMLElement[] = []
  for (const child of select.children) {
    if (child instanceof HTMLOptionElement) {
      if (listed(child)) nodes.push(add(child, child.disabled))
    } else if (child instanceof HTMLOptGroupElement && !isHidden(child)) {
      const options = [...child.querySelectorAll('option')].filter((option) => listed(option, child.label))
      // A group with nothing left goes; one that had nothing keeps its name, as in a native list.
      if (options.length === 0 && typed !== undefined && typed !== '') continue
      const group = select.ownerDocument.createElement('div')
      const label = select.ownerDocument.createElement('div')
      label.dataset['glassSelectLabel'] = ''
      label.id = freshId('select-group')
      label.textContent = child.label
      label.style.setProperty('--glass-i', String(first + made.length))
      group.setAttribute('role', 'group')
      group.dataset['glassSelectGroup'] = ''
      group.setAttribute('aria-labelledby', label.id)
      group.append(label)
      for (const option of options) group.append(add(option, option.disabled || child.disabled))
      nodes.push(group)
    }
  }
  list.replaceChildren(...nodes)
  return made
}
/** The parts of a select the core makes. */
export type Shell = { trigger: HTMLButtonElement; value: HTMLElement; content: HTMLElement; list: HTMLElement }

/**
 * Puts the button and the list after the `<select>`, names them from its labels, and takes the `<select>` out of sight
 * (`restore` gets what puts back what this wrote).
 */
export function buildShell(select: HTMLSelectElement, parts: Shell, restore: (() => void)[]): void {
  const { trigger, value, content, list } = parts
  const listId = ensureId(content, 'select-list', restore)
  const triggerId = ensureId(trigger, 'select-trigger', restore)
  const labels = [...select.labels].map((label) => ensureId(label, 'select-label', restore))
  trigger.type = 'button'
  trigger.setAttribute('role', 'combobox')
  trigger.setAttribute('aria-haspopup', 'listbox')
  trigger.setAttribute('aria-expanded', 'false')
  trigger.setAttribute('aria-controls', listId)
  trigger.dataset['glassSelectTrigger'] = ''
  // The material of a GlassButton (glass.css); the select's own rules after it set its size and layout.
  trigger.dataset['glassButton'] = ''
  value.dataset['glassSelectValue'] = ''
  trigger.append(value)
  list.setAttribute('role', 'listbox')
  list.dataset['glassSelectList'] = ''
  list.tabIndex = -1
  const name = select.getAttribute('aria-label')
  if (labels.length > 0) {
    trigger.setAttribute('aria-labelledby', [...labels, triggerId].join(' '))
    list.setAttribute('aria-labelledby', labels.join(' '))
  } else if (name !== null) {
    trigger.setAttribute('aria-label', name)
    list.setAttribute('aria-label', name)
  }
  content.append(list)
  select.after(trigger, content)
  restore.push(
    setAttribute(select, 'aria-hidden', 'true'),
    setAttribute(select, 'tabindex', '-1'),
    setAttribute(select, 'data-glass-select-native', ''),
  )
}

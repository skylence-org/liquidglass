/*!
 * The search field of Liquid Glass UI's GlassSelect (github.com/bilalgursen/liquid-glass, 3.4.29:
 * src/components/liquid-glass/glass-select.tsx), its look and what it does. MIT License, Copyright (c) 2026 Bilal
 * Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The field over a select's options that narrows them as you type (`search`). Focus stays in it: the row the arrows are
 * on is its `aria-activedescendant`. For assistive technology the popup is then a dialog with a combobox and its
 * listbox in it (theirs calls it a listbox and focuses a text field inside).
 */

import { freshId } from './popup.ts'
import { searchStatus } from './search.ts'
import { isBlank } from './select-match.ts'
import type { GlassSelectOptions } from './select-types.ts'

export class SelectSearch {
  readonly input: HTMLInputElement
  readonly field: HTMLElement
  readonly #list: HTMLElement
  readonly #empty: HTMLElement
  readonly #status: HTMLElement
  readonly #options: GlassSelectOptions

  /** Puts the field before `list`, and what shows and is told without a match after it. */
  constructor(name: string, trigger: HTMLElement, list: HTMLElement, options: GlassSelectOptions) {
    const doc = list.ownerDocument
    this.#options = options
    this.#list = list
    this.field = doc.createElement('div')
    this.field.dataset['glassSelectSearch'] = ''
    const input = doc.createElement('input')
    this.input = input
    list.id = freshId('select-options')
    for (const [attribute, value] of Object.entries({
      type: 'text',
      role: 'combobox',
      'aria-label': name,
      placeholder: name,
      'aria-autocomplete': 'list',
      'aria-controls': list.id,
      autocomplete: 'off',
      autocorrect: 'off',
      autocapitalize: 'none',
      spellcheck: 'false',
      // No form's: it is not sent, and Enter in it sends nothing.
      form: '',
    }))
      input.setAttribute(attribute, value)
    this.field.append(input)
    this.#empty = doc.createElement('div')
    this.#empty.dataset['glassSelectEmpty'] = ''
    this.#status = doc.createElement('div')
    this.#status.dataset['glassSelectStatus'] = ''
    this.#status.setAttribute('role', 'status')
    list.before(this.field)
    list.after(this.#empty, this.#status)
    trigger.setAttribute('aria-haspopup', 'dialog')
    const popup = list.parentElement
    if (popup === null) return
    popup.dataset['searchable'] = ''
    popup.setAttribute('role', 'dialog')
    for (const attribute of ['aria-labelledby', 'aria-label']) {
      const label = list.getAttribute(attribute)
      if (label !== null) popup.setAttribute(attribute, label)
    }
  }

  /** What is typed, or `''` for nothing to look for. */
  get typed(): string {
    return isBlank(this.input.value) ? '' : this.input.value
  }

  /** The list was made for what is typed, with this many options in it. */
  found(results: number): void {
    const { empty = 'No results', status } = this.#options
    this.input.setAttribute('aria-expanded', String(results > 0))
    this.#list.hidden = results === 0
    this.#empty.textContent = results === 0 ? empty : ''
    const told = (): string => status?.(results) ?? (results === 0 ? empty : searchStatus(results))
    this.#status.textContent = this.typed === '' ? '' : told()
  }

  /** The row the arrows are on, for assistive technology. */
  point(row: HTMLElement | undefined): void {
    if (row === undefined) this.input.removeAttribute('aria-activedescendant')
    else this.input.setAttribute('aria-activedescendant', row.id)
  }
}

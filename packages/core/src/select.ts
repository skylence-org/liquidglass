/*!
 * The behaviour and look of Liquid Glass UI's GlassSelect (github.com/bilalgursen/liquid-glass, ce60ac1:
 * src/components/liquid-glass/glass-select.tsx), on a native `<select>` where theirs is on the UI SDK's. MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * A select whose list is glass. The native `<select>` stays in the page, out of sight: it is what a form submits,
 * what a `<label for>` names, what `disabled`, `required` and `form.reset()` act on, and where `input` and `change`
 * are heard. A button (`role="combobox"`) shows its value and opens a list of the options (`role="listbox"`) made
 * from the `<option>`s each time it opens, as a popup (popup.ts) as wide as the button.
 *
 * Keys, as a native select has them: the arrows, Enter or Space on the button open the list on the chosen option; in
 * it the arrows, Home and End move, typing a word finds an option, Enter or Space chooses, Escape and a press outside
 * close it. Typing on the shut button chooses the option it finds.
 */

import { matchLabel, stepTo, Typeahead } from './menu-nav.ts'
import { createGlass, type Glass } from './glass.ts'
import { Popup } from './popup.ts'
import { buildRows, buildShell, chooseable, optionLabel, ROW, type Rows } from './select-list.ts'
import type { GlassSelect, GlassSelectOptions } from './select-types.ts'
import type { GlassTier } from './tier.ts'

/** How far below its place an option starts to rise, in px (glass.css: glass-select-rise). */
const RISE = 6

export type { GlassSelect, GlassSelectOptions } from './select-types.ts'

const selects = new WeakMap<HTMLSelectElement, GlassSelect>()

/** Makes a glass select of `select`. One per select: calling it again returns the one it has. */
export function createSelect(select: HTMLSelectElement, options: GlassSelectOptions = {}): GlassSelect {
  const existing = selects.get(select)
  if (existing !== undefined) return existing
  if (select.multiple || select.size > 1) throw new TypeError('createSelect needs a select that chooses one option.')
  const view = new SelectView(select, options)
  selects.set(select, view)
  return view
}

class SelectView implements GlassSelect {
  readonly #select: HTMLSelectElement
  readonly #options: GlassSelectOptions
  readonly trigger: HTMLButtonElement
  readonly #value: HTMLElement
  readonly #content: HTMLElement
  readonly #list: HTMLElement
  readonly #popup: Popup
  readonly #glass: Glass
  readonly #rows: Rows = new WeakMap()
  readonly #restore: (() => void)[] = []
  readonly #offs: (() => void)[] = []
  readonly #observer: MutationObserver
  readonly #typed = new Typeahead()
  #buttons: HTMLElement[] = []
  /** When the list was last opened (ms). */
  #opened = 0
  #destroyed = false

  constructor(select: HTMLSelectElement, options: GlassSelectOptions) {
    const doc = select.ownerDocument
    this.#select = select
    this.#options = options
    this.trigger = doc.createElement('button')
    this.#value = doc.createElement('span')
    this.#content = doc.createElement('div')
    this.#list = doc.createElement('div')
    this.#popup = new Popup(this.#content, 'select', {
      trigger: this.trigger,
      align: 'start',
      matchWidth: true,
      // Theirs lies 12px from the button (glass-select.tsx: SelectContent sideOffset={12}).
      sideOffset: 12,
      ...options,
      onHidden: this.#hidden,
      initialFocus: this.#initial,
    })
    buildShell(
      select,
      { trigger: this.trigger, value: this.#value, content: this.#content, list: this.#list },
      this.#restore,
    )
    // The button is a glass host, as a GlassButton is (theirs: a glass host with GlassPopupAnchor in it): the same
    // renderer pass, with the css material of glass.css (data-glass-button) until it draws or where it cannot.
    this.#glass = createGlass(this.trigger, {
      interactive: true,
      pull: true,
      ...(options.backdrop === undefined ? {} : { backdrop: options.backdrop }),
      ...(options.live === undefined ? {} : { live: options.live }),
      ...(options.tier === undefined ? {} : { tier: options.tier }),
    })
    this.#observer = new MutationObserver(() => {
      this.sync()
    })
    this.#observer.observe(select, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['disabled', 'label', 'value', 'required'],
    })
    this.#listen()
    this.sync()
    if (options.open === true && !select.disabled) this.#open(false)
  }

  get open(): boolean {
    return this.#popup.open
  }

  get tier(): GlassTier {
    return this.#popup.tier
  }

  show(): void {
    this.#show(true)
  }

  #show(rise: boolean): void {
    if (this.#destroyed || this.#popup.open || this.#select.disabled) return
    this.#open(rise)
    this.#options.onOpenChange?.(true)
  }

  /** `rise`: the options come in one after another (glass.css), else they are there at once. */
  #open(rise: boolean): void {
    const list = this.#list
    this.#rebuild()
    this.#opened = performance.now()
    list.style.setProperty('--glass-arrived', '0ms')
    delete list.dataset['glassRise']
    this.#popup.show()
    // A list that fits shows no scrollbar for the px its options have yet to rise; a long one scrolls from the start.
    if (rise) list.dataset['glassRise'] = list.scrollHeight > list.clientHeight + RISE ? 'long' : 'fits'
    this.trigger.setAttribute('aria-expanded', 'true')
  }

  close(): void {
    this.#popup.hide()
  }

  sync(): void {
    if (this.#destroyed) return
    const chosen = this.#select.selectedOptions[0]
    this.#value.textContent = chosen === undefined ? '' : optionLabel(chosen)
    if (chosen?.value === '') this.#value.dataset['placeholder'] = ''
    else delete this.#value.dataset['placeholder']
    this.trigger.disabled = this.#select.disabled
    this.trigger.setAttribute('aria-required', String(this.#select.required))
    if (this.#popup.open) this.#rebuild()
  }

  setTempo(tempo: GlassSelectOptions['tempo']): void {
    this.#popup.setTempo(tempo)
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    this.#observer.disconnect()
    this.#popup.destroy()
    this.#glass.destroy()
    for (const off of this.#offs) off()
    this.trigger.remove()
    this.#content.remove()
    for (const restore of this.#restore.toReversed()) restore()
    selects.delete(this.#select)
  }

  #listen(): void {
    const select = this.#select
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
    on(this.trigger, 'click', this.#triggerClick)
    on(this.trigger, 'keydown', this.#triggerKey)
    on(this.#list, 'keydown', this.#listKey)
    on(this.#list, 'click', this.#rowClick)
    on(this.#list, 'pointermove', this.#pointermove)
    // A label that names the select, or a script that focuses it, reaches the button.
    on(select, 'focus', () => {
      this.trigger.focus()
    })
    on(select, 'change', () => {
      this.sync()
    })
    const { form } = select
    if (form !== null) {
      const reset = (): void => {
        window.setTimeout(() => {
          this.sync()
        }, 0)
      }
      form.addEventListener('reset', reset)
      this.#offs.push(() => {
        form.removeEventListener('reset', reset)
      })
    }
  }

  /** The rows that can be chosen. */
  get #enabled(): HTMLElement[] {
    return this.#buttons.filter((row) => !Object.hasOwn(row.dataset, 'disabled'))
  }

  #rebuild(): void {
    const had = this.#list.contains(this.#list.ownerDocument.activeElement)
    // Rows made again while the list comes in carry on from where the ones before them were.
    this.#list.style.setProperty('--glass-arrived', `${Math.round(performance.now() - this.#opened)}ms`)
    this.#buttons = buildRows(this.#select, this.#list, this.#rows)
    if (had) this.#initial().focus({ preventScroll: true })
  }

  /** Where focus goes when the list opens: the chosen option. */
  readonly #initial = (): HTMLElement => {
    const chosen = this.#buttons.find(
      (row) => row.getAttribute('aria-selected') === 'true' && !Object.hasOwn(row.dataset, 'disabled'),
    )
    return chosen ?? this.#enabled[0] ?? this.#list
  }

  readonly #hidden = (): void => {
    this.trigger.setAttribute('aria-expanded', 'false')
    this.#typed.reset()
    // Focus comes back to the button unless the visitor went on to something else.
    const active = this.trigger.ownerDocument.activeElement
    if (active === null || active === this.trigger.ownerDocument.body || this.#content.contains(active))
      this.trigger.focus({ preventScroll: true })
    this.#options.onOpenChange?.(false)
  }

  readonly #triggerClick = (): void => {
    if (this.#popup.open) this.#popup.dismiss('close')
    else this.show()
  }

  readonly #triggerKey = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || this.#select.disabled) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      // As theirs: what a key opens is there at once.
      this.#show(false)
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // A shut select chooses what typing finds, as a native one does: an option that cannot be chosen is not found.
      const options = [...this.#select.options].filter((option) => chooseable(option))
      const query = this.#typed.push(event.key, event.timeStamp)
      const found =
        options[
          matchLabel(
            options.map((option) => optionLabel(option)),
            options.findIndex((option) => option.selected),
            query,
          )
        ]
      if (found !== undefined) this.#commit(found)
    }
  }

  /** Chooses `option`: the select changes, and says so as a native one does (`input`, then `change`). */
  #commit(option: HTMLOptionElement): void {
    const select = this.#select
    if (option.disabled || (option.parentElement instanceof HTMLOptGroupElement && option.parentElement.disabled))
      return
    const changed = select.selectedIndex !== option.index
    select.selectedIndex = option.index
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
    // What the select holds now is what shows: a controlled one may have been put back by its owner.
    this.sync()
  }

  #choose(row: HTMLElement): void {
    const option = this.#rows.get(row)
    if (option === undefined || Object.hasOwn(row.dataset, 'disabled')) return
    this.#commit(option)
    this.#popup.dismiss('close')
  }

  readonly #listKey = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return
    const rows = this.#enabled
    const current = rows.findIndex((row) => row === event.target)
    const moved = stepTo(event.key, current, rows.length, false)
    if (moved >= 0) {
      event.preventDefault()
      rows[moved]?.focus()
    } else if ((event.key === 'Enter' || event.key === ' ') && current >= 0) {
      event.preventDefault()
      const row = rows[current]
      if (row !== undefined) this.#choose(row)
    } else if (event.key === 'Tab') this.#popup.dismiss('outside')
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const query = this.#typed.push(event.key, event.timeStamp)
      rows[
        matchLabel(
          rows.map((row) => row.textContent),
          current,
          query,
        )
      ]?.focus()
    }
  }

  readonly #rowClick = (event: MouseEvent): void => {
    const row = event.target instanceof Element ? event.target.closest<HTMLElement>(ROW) : null
    if (row !== null) this.#choose(row)
  }

  readonly #pointermove = (event: PointerEvent): void => {
    const row = event.target instanceof Element ? event.target.closest<HTMLElement>(ROW) : null
    if (row !== null && !Object.hasOwn(row.dataset, 'disabled') && row !== row.ownerDocument.activeElement)
      row.focus({ preventScroll: true })
  }
}

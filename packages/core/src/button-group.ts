/*!
 * The behaviour of Liquid Glass UI's GlassButtonGroup (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-button-group.tsx), which that file takes from UI SDK's toolbar. MIT License, Copyright (c)
 * 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts. The selection follows Zag.js's
 * toggle group (MIT) and the browser's own radio group.
 */

/**
 * A group of buttons in one body of glass: Liquid Glass UI's GlassButtonGroup. The body is button
 * glass (createGlass, as a GlassButton has), so pointing at any item swells the whole body and a
 * press grows it; the items are plain buttons with no glass of their own. The group is a toolbar:
 * one tab stop, and the arrow keys (Home and End too) move between its items. Where the items are
 * a choice (`selection`), they are a radio group (one is picked, the arrow keys pick as they move)
 * or toggle buttons (`aria-pressed`). An element that holds other groups is only their frame.
 */

import { itemsOf, keysOf, marks, stepTo, unusable, valueOf, type Marks } from './button-group-dom.ts'
import { createGlass, type Glass, type GlassMaterial, type GlassOptions } from './glass.ts'
import { watchReveal } from './button-group-reveal.ts'
import { watchSwap } from './swap.ts'

export type ButtonGroupOrientation = 'horizontal' | 'vertical'
/** What the items are: `none` (actions), `single` (one picked: radios) or `multiple` (any number: toggle buttons). */
export type ButtonGroupSelection = 'none' | 'single' | 'multiple'

export type GlassButtonGroupOptions = Pick<
  GlassOptions,
  'refraction' | 'bevel' | 'tint' | 'backdrop' | 'live' | 'interactive' | 'pull' | 'tier'
> & {
  /** `tinted` (the default: white, or the group's own background colour) or `clear`, which bends and tints the backdrop. */
  material?: GlassMaterial
  /** Side by side (default) or stacked: which arrow keys move. */
  orientation?: ButtonGroupOrientation
  /** What the items are. Default `none`. */
  selection?: ButtonGroupSelection
  /** The picked items' values (an item's `data-value`, else its `value` attribute, else its place). Default: those the markup marks (`aria-pressed`, `aria-checked`). */
  value?: readonly string[]
  /** Whether the arrow keys wrap from the last item to the first. Default true. */
  loop?: boolean
  /** Stops every item from being used. They stay reachable with the arrow keys, so the group keeps its tab stop. */
  disabled?: boolean
  /** Called with the picked values when the user changes them (not when `setValue` does). */
  onValueChange?: (value: string[]) => void
}

export type GlassButtonGroup = {
  /** The picked items' values. */
  readonly value: readonly string[]
  /** The tier drawing the body's glass, `css` where it has none (a frame, a group inside another). */
  readonly tier: 'css' | 'svg' | 'webgl2'
  /** Picks these items (one of them with `single`); `onValueChange` is not called. */
  setValue(value: readonly string[]): void
  /** Stops every item from being used, or lets them be. */
  setDisabled(disabled: boolean): void
  /** Takes the group off: its glass, listeners and the attributes it set; the element is left as it was. Safe to call twice. */
  destroy(): void
}

const groups = new WeakMap<HTMLElement, GlassButtonGroup>()

/**
 * Makes a button group of `element`, whose buttons and links are its items (`data-glass-item` marks
 * another element as one, `data-glass-text` one that is not). The outermost group is the toolbar;
 * a group inside it is a `group` of it, with a body of glass of its own, and the toolbar's keys reach
 * its items. One per element: calling it again returns the group the element has.
 */
export function createButtonGroup(element: HTMLElement, options: GlassButtonGroupOptions = {}): GlassButtonGroup {
  const existing = groups.get(element)
  if (existing !== undefined) return existing
  const view = new GroupView(element, options)
  groups.set(element, view)
  return view
}

const GROUP = '[data-glass-button-group]'
/** The shadow of a stacked body, as a share of one button's (the kit's own tuning for it). */
const STACKED = { softness: 0.35, offset: 0.35 }

class GroupView implements GlassButtonGroup {
  readonly #element: HTMLElement
  readonly #options: GlassButtonGroupOptions
  readonly #marks: Marks = marks()
  readonly #offs: (() => void)[] = []
  /** The body's glass: none on a frame, which only holds other groups. */
  readonly #glass: Glass | null
  /** Whether this is the toolbar (or the radio group): a group inside another leaves the keys and the choice to it. */
  readonly #owner: boolean
  #picked: string[] = []
  #disabled: boolean
  #current: HTMLElement | null = null
  #destroyed = false

  constructor(element: HTMLElement, options: GlassButtonGroupOptions) {
    this.#element = element
    this.#options = options
    this.#disabled = options.disabled === true
    this.#owner = (element.parentElement?.closest(GROUP) ?? null) === null
    const frame = element.querySelector(GROUP) !== null
    this.#glass = frame ? null : createGlass(element, glassOptions(options))
    this.#marks.put(element, 'data-glass-button-group', '')
    this.#marks.put(element, 'data-glass-orientation', options.orientation ?? 'horizontal')
    if (this.#owner) {
      this.#picked = this.#initial()
      this.#listen()
    } else {
      this.#marks.put(element, 'role', element.getAttribute('role') ?? 'group')
    }
    this.#sync()
  }

  get value(): readonly string[] {
    return [...this.#picked]
  }

  get tier(): 'css' | 'svg' | 'webgl2' {
    return this.#glass?.tier ?? 'css'
  }

  setValue(value: readonly string[]): void {
    if (this.#destroyed || !this.#owner) return
    const next = this.#fit(value)
    if (next.length === this.#picked.length && next.every((v, i) => v === this.#picked[i])) return
    this.#picked = next
    this.#sync()
  }

  setDisabled(disabled: boolean): void {
    if (this.#destroyed || this.#disabled === disabled) return
    this.#disabled = disabled
    this.#sync()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    groups.delete(this.#element)
    for (const off of this.#offs.toReversed()) off()
    this.#glass?.destroy()
    this.#marks.restore()
  }

  get #selection(): ButtonGroupSelection {
    return this.#options.selection ?? 'none'
  }

  /** The picked values at the start: yours, else what the markup says. */
  #initial(): string[] {
    if (this.#options.value !== undefined) return this.#fit(this.#options.value)
    const marked = itemsOf(this.#element).flatMap((item, index) =>
      item.getAttribute('aria-pressed') === 'true' || item.getAttribute('aria-checked') === 'true'
        ? [valueOf(item, index)]
        : [],
    )
    return this.#fit(marked)
  }

  /** Values as the selection allows: none, one, or any number of the items there are. */
  #fit(value: readonly string[]): string[] {
    if (this.#selection === 'none') return []
    const unique = [...new Set(value)]
    return this.#selection === 'single' ? unique.slice(0, 1) : unique
  }

  #listen(): void {
    const element = this.#element
    element.addEventListener('click', this.#clicked, true)
    element.addEventListener('keydown', this.#keyed)
    element.addEventListener('focusin', this.#focused)
    this.#offs.push(() => {
      element.removeEventListener('click', this.#clicked, true)
      element.removeEventListener('keydown', this.#keyed)
      element.removeEventListener('focusin', this.#focused)
    })
    const watch = new MutationObserver(this.#sync)
    watch.observe(element, { childList: true, subtree: true, attributeFilter: ['disabled'], attributes: true })
    const swap = watchSwap(element, ':is(button, a[href], [data-glass-item]):not([data-glass-reveal])')
    this.#offs.push(() => {
      watch.disconnect()
      swap.destroy()
    }, watchReveal(element))
  }

  /** Writes what the group is into the markup: its roles, its items' state and the one tab stop. */
  readonly #sync = (): void => {
    if (this.#destroyed) return
    const element = this.#element
    const set = this.#marks.put.bind(this.#marks)
    const items = itemsOf(element)
    if (this.#owner) {
      const single = this.#selection === 'single'
      set(element, 'role', element.getAttribute('role') ?? (single ? 'radiogroup' : 'toolbar'))
      set(element, 'aria-orientation', this.#options.orientation ?? 'horizontal')
      set(element, 'data-disabled', this.#disabled ? '' : null)
      this.#mark(items)
    }
  }

  #mark(items: HTMLElement[]): void {
    const set = this.#marks.put.bind(this.#marks)
    const selection = this.#selection
    const usable = items.filter((item) => !unusable(item))
    if (this.#current === null || !usable.includes(this.#current)) {
      this.#current =
        usable.find((item) => this.#picked.includes(valueOf(item, items.indexOf(item)))) ?? usable[0] ?? null
    }
    for (const [index, item] of items.entries()) {
      const on = this.#picked.includes(valueOf(item, index))
      set(item, 'tabindex', item === this.#current ? '0' : '-1')
      set(item, 'aria-disabled', this.#disabled && !unusable(item) ? 'true' : null)
      set(item, 'data-state', selection === 'none' ? null : on ? 'on' : 'off')
      if (selection === 'single') {
        set(item, 'role', 'radio')
        set(item, 'aria-checked', String(on))
        set(item, 'aria-pressed', null)
      } else if (selection === 'multiple') {
        set(item, 'role', null)
        set(item, 'aria-pressed', String(on))
        set(item, 'aria-checked', null)
      }
    }
  }

  readonly #focused = (event: FocusEvent): void => {
    const item = this.#itemOf(event.target)
    if (item === null || unusable(item)) return
    this.#current = item
    this.#sync()
  }

  readonly #clicked = (event: MouseEvent): void => {
    const item = this.#itemOf(event.target)
    if (item === null) return
    if (this.#disabled) {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    this.#choose(item)
  }

  readonly #keyed = (event: KeyboardEvent): void => {
    const item = this.#itemOf(event.target)
    if (item === null || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    const element = this.#element
    const usable = itemsOf(element).filter((each) => !unusable(each))
    const keys = keysOf(this.#options.orientation === 'vertical', getComputedStyle(element).direction === 'rtl')
    const to = stepTo(event.key, keys, usable.indexOf(item), usable.length, this.#options.loop !== false)
    const target = usable[to]
    if (to < 0 || target === undefined) return
    event.preventDefault()
    this.#current = target
    target.focus()
    // (As the browser's radio group: the arrow keys pick the item they reach.)
    if (this.#selection === 'single' && !this.#disabled && target !== item) this.#choose(target)
    else this.#sync()
  }

  #itemOf(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) return null
    const item = target.closest<HTMLElement>('button, a[href], [data-glass-item]')
    return item !== null && itemsOf(this.#element).includes(item) ? item : null
  }

  /** The user picks an item: its choice changes as the selection says, and the owner hears of it. */
  #choose(item: HTMLElement): void {
    const selection = this.#selection
    if (selection === 'none' || unusable(item)) return
    const items = itemsOf(this.#element)
    const value = valueOf(item, items.indexOf(item))
    const was = this.#picked
    const next =
      selection === 'single' ? [value] : was.includes(value) ? was.filter((v) => v !== value) : [...was, value]
    if (next.length === was.length && next.every((v, i) => v === was[i])) return
    this.#picked = next
    this.#sync()
    this.#options.onValueChange?.([...next])
    this.#element.dispatchEvent(new Event('change', { bubbles: true }))
  }
}

/** What createGlass is given: the body's glass is button glass that answers the pointer, as a button's. */
function glassOptions(options: GlassButtonGroupOptions): GlassOptions {
  const { refraction, bevel, tint, material, backdrop, live, interactive, pull, tier } = options
  return {
    ...(refraction === undefined ? {} : { refraction }),
    ...(bevel === undefined ? {} : { bevel }),
    ...(tint === undefined ? {} : { tint }),
    // (Theirs is tinted unless it is asked for clear: white, or the group's own colour.)
    material: material ?? 'tinted',
    ...(backdrop === undefined ? {} : { backdrop }),
    ...(live === undefined ? {} : { live }),
    // The glass sizes its shadow by its height: a stack is several buttons tall, and has about one button's.
    ...(options.orientation === 'vertical' ? { shadow: STACKED } : {}),
    interactive: interactive ?? true,
    // (Theirs pulls: GlassLayer's default.)
    pull: pull ?? true,
    ...(tier === undefined ? {} : { tier }),
  }
}

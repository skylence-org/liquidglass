/*!
 * The motion below is Liquid Glass UI's GlassAccordion's (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-accordion.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * An accordion of glass: Liquid Glass UI's GlassAccordion, a list of glass pills that each grow into a
 * card (`pills`), or a block of glass tiles that part to let one open (`tiles`). The behaviour is the
 * WAI-ARIA accordion's, on native elements: a heading holds a `<button>` (so Enter, Space and
 * `disabled` are the browser's), it opens the region it controls, and the arrow keys, Home and End move
 * between the buttons. What the accordion adds is the motion, on the engine's frame (frames.ts), and
 * glass on every item (card glass, glass.ts): the item's size is written on the frame the glass draws.
 *
 * The markup it works on (the React binding writes it; the data attributes are the contract):
 *
 *   <div data-glass-accordion data-glass-variant="pills|tiles">
 *     <div data-glass-accordion-item data-value="a" [data-disabled]>
 *       [<div data-glass-accordion-clip>]            pills only: cuts what the pill shows to its shape
 *         <h3 data-glass-accordion-heading><button data-glass-accordion-trigger>Label</button></h3>
 *         <div data-glass-accordion-panel><div>Content</div></div>
 *       [</div>]
 *     </div>
 *   </div>
 *
 * The panel's first child holds the content: its own height is what the panel grows to.
 */

import { focused } from './focus.ts'
import { loopOf, type FrameLoop } from './frames.ts'
import { createGlass, type Glass } from './glass.ts'
import * as motion from './accordion-motion.ts'
import {
  neighbourOf,
  glassOptions,
  type AccordionEntry,
  type AccordionVariant,
  type GlassAccordion,
  type GlassAccordionOptions,
} from './accordion-options.ts'
import { ITEM, has, jump, part, same, writeItem } from './accordion-parts.ts'
import { Pills } from './accordion-pills.ts'
import { Tiles } from './accordion-tiles.ts'
import { markTempo, tempoOf } from './tempo.ts'

const accordions = new WeakMap<HTMLElement, GlassAccordion>()
let made = 0

/**
 * Makes an accordion of `root`. One per element: calling it again returns the one it has. Items that
 * come and go are picked up. Each item gets glass; where WebGL2 cannot draw it (no `backdrop`, no
 * WebGL2) glass.css draws it (the css tier).
 */
export function createAccordion(root: HTMLElement, options: GlassAccordionOptions = {}): GlassAccordion {
  const existing = accordions.get(root)
  if (existing !== undefined) return existing
  const view = new AccordionView(root, options)
  accordions.set(root, view)
  return view
}

class AccordionView implements GlassAccordion {
  readonly #root: HTMLElement
  readonly #options: GlassAccordionOptions
  readonly #variant: AccordionVariant
  readonly #controlled: boolean
  readonly #loop: FrameLoop
  readonly #id = ++made
  readonly #glasses = new Map<HTMLElement, Glass>()
  readonly #pills = new Pills()
  readonly #tiles = new Tiles()
  readonly #observer: MutationObserver
  readonly #unmarkTempo: () => void
  #value: string[]
  #reported = ''
  #destroyed = false

  constructor(root: HTMLElement, options: GlassAccordionOptions) {
    this.#root = root
    this.#options = options
    this.#variant = options.variant ?? 'pills'
    this.#controlled = options.value !== undefined
    const win = root.ownerDocument.defaultView
    if (win === null) throw new Error('createAccordion: the element is not in a window')
    this.#loop = loopOf(win)
    this.#value = options.value ?? options.defaultValue ?? []
    root.dataset['glassAccordion'] = ''
    root.dataset['glassVariant'] = this.#variant
    this.#unmarkTempo = markTempo(root, options.tempo)
    root.addEventListener('click', this.#click)
    root.addEventListener('keydown', this.#keydown)
    this.#observer = new MutationObserver(this.#changed)
    this.#observer.observe(root, { subtree: true, childList: true })
    this.#changed()
  }

  get value(): string[] {
    return [...this.#value]
  }

  setValue(value: string[]): void {
    if (this.#destroyed) return
    this.#apply(this.#clean(value), false)
  }

  neighbour(offset: -1 | 1): AccordionEntry | undefined {
    return neighbourOf(this.#entries(), this.#value, offset)
  }

  step(offset: -1 | 1): boolean {
    const to = this.neighbour(offset)
    return to === undefined ? false : this.#request([to.value])
  }

  closeAll(): boolean {
    if (this.#value.length === 0 || this.#options.collapsible === false) return false
    return this.#request([])
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    accordions.delete(this.#root)
    this.#root.removeEventListener('click', this.#click)
    this.#root.removeEventListener('keydown', this.#keydown)
    this.#observer.disconnect()
    this.#loop.remove(this.#tick)
    for (const glass of this.#glasses.values()) glass.destroy()
    this.#glasses.clear()
    for (const item of this.#items()) this.#clear(item)
    delete this.#root.dataset['glassAccordion']
    delete this.#root.dataset['glassVariant']
    this.#unmarkTempo()
  }

  // ── The DOM ──

  /** This accordion's own: not those of an accordion inside one of its cards. */
  #items(): HTMLElement[] {
    return [...this.#root.querySelectorAll<HTMLElement>(ITEM)].filter(
      (el) => el.closest('[data-glass-accordion]') === this.#root,
    )
  }

  /** An item's value: its `data-value`, else where it stands, so an item without one still steps. */
  #valueOf(item: HTMLElement, index: number): string {
    return item.dataset['value'] ?? String(index)
  }

  #entries(): AccordionEntry[] {
    return this.#items().map((item, i) => ({ value: this.#valueOf(item, i), disabled: this.#disabled(item) }))
  }

  #disabled(item: HTMLElement): boolean {
    const trigger = part(item, 'trigger')
    return has(item, 'disabled') || (trigger instanceof HTMLButtonElement && trigger.disabled)
  }

  /** Only values of items that are there, and one when the accordion is not `multiple`. */
  #clean(value: readonly string[]): string[] {
    const items = this.#items()
    const known = new Set(items.map((item, i) => this.#valueOf(item, i)))
    const kept = items.length === 0 ? [...value] : value.filter((v) => known.has(v))
    return this.#options.multiple === true ? [...new Set(kept)] : kept.slice(0, 1)
  }

  /** Items came or went: they get glass (or lose it), their state is written, the owner is told. */
  readonly #changed = (): void => {
    if (this.#destroyed) return
    const items = this.#items()
    for (const [item, glass] of this.#glasses) {
      if (items.includes(item)) continue
      glass.destroy()
      this.#glasses.delete(item)
    }
    for (const item of items) if (!this.#glasses.has(item)) this.#glasses.set(item, this.#glassOf(item))
    this.#value = this.#clean(this.#value)
    this.#aim(false)
    const entries = this.#entries()
    const key = JSON.stringify(entries)
    if (key === this.#reported) return
    this.#reported = key
    this.#options.onItemsChange?.(entries)
  }

  #glassOf(item: HTMLElement): Glass {
    return createGlass(item, glassOptions(this.#options))
  }

  // ── Opening and closing ──

  /** Asks for `next`; an accordion that is not controlled takes it at once. False when it changes nothing. */
  #request(next: string[]): boolean {
    const wanted = this.#clean(next)
    if (same(wanted, this.#value)) return false
    this.#options.onValueChange?.(wanted)
    if (!this.#controlled) this.#apply(wanted, false)
    return true
  }

  #toggle(value: string): void {
    if (this.#value.includes(value)) {
      // (One stays open without `collapsible`.)
      if (this.#options.collapsible === false && this.#value.length === 1) return
      this.#request(this.#value.filter((v) => v !== value))
    } else this.#request(this.#options.multiple === true ? [...this.#value, value] : [value])
  }

  readonly #click = (event: MouseEvent): void => {
    const { target } = event
    const trigger = target instanceof Element ? target.closest<HTMLElement>('[data-glass-accordion-trigger]') : null
    if (trigger === null || trigger.closest('[data-glass-accordion]') !== this.#root) return
    const item = trigger.closest<HTMLElement>(ITEM)
    if (item === null || this.#disabled(item)) return
    // Safari on macOS gives a pressed button no focus, and Escape and the arrows are heard where focus is: the pressed
    // trigger takes it, unless the page keeps it on something else. (A click with no pointer behind it is a script's or a key's.)
    const active = focused(this.#root.ownerDocument)
    if (event.detail > 0 && (active === null || active.contains(this.#root))) trigger.focus({ preventScroll: true })
    this.#toggle(this.#valueOf(item, this.#items().indexOf(item)))
  }

  readonly #keydown = (event: KeyboardEvent): void => {
    const { target } = event
    if (!(target instanceof HTMLElement) || target.closest('[data-glass-accordion]') !== this.#root) return
    if (event.defaultPrevented) return
    if (event.key === 'Escape') {
      // Escape hands the open card back to its pill. (Focus follows: see `#follow`.)
      if (this.#variant === 'pills' && this.closeAll()) event.preventDefault()
      return
    }
    if (!target.matches('[data-glass-accordion-trigger]')) return
    const triggers = this.#items()
      .filter((item) => !this.#disabled(item) && !(this.#variant === 'pills' && has(item, 'open')))
      .map((item) => part(item, 'trigger'))
      .filter((t) => t !== null)
    const to = jump(event.key, triggers.indexOf(target), triggers.length)
    if (to === undefined) return
    event.preventDefault()
    triggers[to]?.focus()
  }

  /** Writes the state on the items, then moves what changed. `still`: go there at once. */
  #apply(value: string[], still: boolean): void {
    this.#value = value
    this.#aim(still)
  }

  /** The state in the DOM, and an id for each part to tie them. */
  #write(): void {
    this.#items().forEach((item, i) => {
      writeItem(
        item,
        this.#value.includes(this.#valueOf(item, i)),
        `glass-accordion-${this.#id}-${i}`,
        this.#variant === 'pills',
      )
    })
  }

  // ── The motion ──

  readonly #tick = (dt: number): boolean => {
    const items = this.#items()
    return this.#variant === 'tiles' ? this.#tiles.step(items, dt, this.#feel()) : this.#pills.step(items, dt)
  }

  #feel(): { k: number; c: number } {
    const spring = tempoOf(this.#options.tempo) === 'quick' ? motion.SPRING_QUICK : motion.SPRING
    return { k: spring.stiffness, c: this.#options.bounce === false ? spring.flat : spring.bounce }
  }

  /** Writes the state, then heads every item that opened or closed for its new rest, and asks for frames if any moves. */
  #aim(still: boolean): void {
    // Measured with the state written: an opening card is as large as its content, not as its label.
    this.#write()
    const items = this.#items()
    const instant = still || this.#loop.still
    let moving: boolean
    if (this.#variant === 'tiles') moving = this.#tiles.aim(items, instant)
    else {
      const changed = this.#pills.aim(items, instant, tempoOf(this.#options.tempo) === 'quick')
      this.#follow(changed.opened, changed.closed, items)
      moving = changed.moving
    }
    if (moving) this.#loop.request(this.#tick)
  }

  /**
   * Focus follows the card: into the one a pill has just opened, and back to the pill when its card
   * closes and no other opens (Escape, the close button). The up and down buttons keep it, so
   * pressing one again keeps stepping.
   */
  #follow(opened: HTMLElement | null, closed: HTMLElement | null, items: readonly HTMLElement[]): void {
    const active = this.#root.ownerDocument.activeElement
    if (!(active instanceof HTMLElement) || !this.#root.contains(active)) return
    const onLabel = active.closest('[data-glass-accordion-heading]') !== null
    if (opened !== null && onLabel) part(opened, 'panel')?.focus({ preventScroll: true })
    else if (closed !== null && !onLabel && !items.some((item) => has(item, 'open')))
      part(closed, 'trigger')?.focus({ preventScroll: true })
  }

  /** An item as it is without the motion: its inline size, space and corners given back to CSS. */
  #clear(item: HTMLElement): void {
    item.style.width = ''
    item.style.height = ''
    this.#tiles.clear(item)
  }
}

/*!
 * The behaviour and look of Liquid Glass UI's GlassPopover (github.com/bilalgursen/liquid-glass, ce60ac1:
 * src/components/liquid-glass/glass-popover.tsx), on native elements where theirs is on the UI SDK's. MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * A small surface of glass that opens against its button: a `popover="manual"` element in the top layer (popup.ts),
 * placed against the trigger (`side`, `align`, flipped when there is no room; `over` lies it over the button as theirs
 * does). Not modal: the page stays live, a press outside or Escape asks to close it, and focus goes back to the button.
 *
 * The markup is yours: the content element holding `data-glass-popover-title`, `data-glass-popover-description` and any
 * `data-glass-popover-close` that should close it. Title and description name and describe it for assistive
 * technology; the trigger gets `aria-haspopup`, `aria-expanded` and `aria-controls`.
 */

import { tabbables } from './focus.ts'
import { ensureId, Popup, setAttribute, type PopupGlassOptions, type PopupOptions } from './popup.ts'
import { morphs } from './popup-morphing.ts'
import type { Dismissal } from './overlay.ts'
import type { Align, Side } from './position.ts'
import type { GlassTier } from './tier.ts'

export type GlassPopoverOptions = PopupGlassOptions & {
  /** The button that opens it: the popover lies against it, and a press on it is never a press outside. */
  trigger: HTMLElement
  /** Which side of the trigger it lies on (default `bottom`). It flips when there is no room. */
  side?: Side
  /** How it lines up along that side (default `center`). */
  align?: Align
  /** The gap between the trigger and the popover, in px (default 8). */
  sideOffset?: number
  /** Moves it along the side, in px (default 0). */
  alignOffset?: number
  /** Lies over the trigger instead of beside it: `edge`, from its near edge, or `center`, round it. Default beside. */
  over?: 'edge' | 'center'
  /** Which way it comes into place: up from below (`bottom`, the default) or down from above (`top`). */
  from?: 'top' | 'bottom'
  /** Escape and Command-Period ask to close (default true). */
  closeOnEscape?: boolean
  /**
   * A press outside, focus moving to another control and Tab out of the popover ask to close it (default true).
   * `false` leaves it open through all three (a popover beside a page that stays in use); Escape still closes it.
   */
  closeOnOutsidePress?: boolean
  /** The visitor asked to close it: return `false` to keep it open (a controlled component). */
  onDismiss?: (dismissal: Dismissal) => boolean | void
  /** It has closed, by whatever means. */
  onHidden?: () => void
  /** The trigger asks to open or close it by a press. Return `false` to leave it as it is (a controlled component). */
  onToggle?: (open: boolean) => boolean | void
}

export type GlassPopover = {
  /** Whether the popover is open. */
  readonly open: boolean
  /** The tier drawing its glass right now: `webgl2` once it has drawn, else `css` or `svg`. */
  readonly tier: GlassTier
  /** Opens it. */
  show(): void
  /** Closes it, calling nothing of `onDismiss`. */
  close(): void
  /** Takes everything off: the glass, the listeners, and the attributes it set, and closes it. Safe to call twice. */
  destroy(): void
}

const popovers = new WeakMap<HTMLElement, GlassPopover>()

/** Makes a glass popover of `element`. One per element: calling it again returns the popover the element has. */
export function createPopover(element: HTMLElement, options: GlassPopoverOptions): GlassPopover {
  const existing = popovers.get(element)
  if (existing !== undefined) return existing
  const view = new PopoverView(element, options)
  popovers.set(element, view)
  return view
}

class PopoverView implements GlassPopover {
  readonly #element: HTMLElement
  readonly #options: GlassPopoverOptions
  readonly #popup: Popup
  readonly #restore: (() => void)[] = []
  readonly #offs: (() => void)[] = []
  /** The names it wrote (`aria-labelledby`, `aria-describedby`): the part each is of, and what takes it off again. */
  readonly #named = new Map<string, { node: HTMLElement; undo: (() => void)[] }>()
  #destroyed = false

  constructor(element: HTMLElement, options: GlassPopoverOptions) {
    this.#element = element
    this.#options = options
    const popupOptions: PopupOptions = {
      opening: morphs(options.from ?? 'bottom'),
      ...options,
      onHidden: () => {
        options.trigger.setAttribute('aria-expanded', 'false')
        options.onHidden?.()
      },
      initialFocus: () => element.querySelector<HTMLElement>('[autofocus]') ?? element,
    }
    this.#popup = new Popup(element, 'popover', popupOptions)
    this.#mark()
    this.#listen()
  }

  get open(): boolean {
    return this.#popup.open
  }

  get tier(): GlassTier {
    return this.#popup.tier
  }

  show(): void {
    if (this.#destroyed || this.#popup.open) return
    this.#name()
    this.#popup.show()
    this.#options.trigger.setAttribute('aria-expanded', 'true')
  }

  close(): void {
    this.#popup.hide()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    this.#popup.destroy()
    for (const off of this.#offs) off()
    for (const attribute of this.#named.keys()) this.#unname(attribute)
    for (const restore of this.#restore.toReversed()) restore()
    popovers.delete(this.#element)
  }

  /** The attributes the browser's accessibility tree reads. */
  #mark(): void {
    const { trigger } = this.#options
    const id = ensureId(this.#element, 'popover', this.#restore)
    this.#restore.push(
      setAttribute(this.#element, 'role', 'dialog'),
      setAttribute(trigger, 'aria-haspopup', 'dialog'),
      setAttribute(trigger, 'aria-expanded', 'false'),
      setAttribute(trigger, 'aria-controls', id),
    )
  }

  #listen(): void {
    const element = this.#element
    const { trigger } = this.#options
    const onTrigger = (): void => {
      const next = !this.#popup.open
      if (this.#options.onToggle?.(next) === false) return
      if (next) this.show()
      else this.#popup.dismiss('close')
    }
    const onClick = (event: MouseEvent): void => {
      const part =
        event.target instanceof Element ? event.target.closest<HTMLElement>('[data-glass-popover-close]') : null
      if (part === null || !element.contains(part) || event.defaultPrevented) return
      if (part instanceof HTMLButtonElement && part.disabled) return
      // A close part marked `data-glass-popover-hold` is closed by its owner (a React part, an action still running).
      if (Object.hasOwn(part.dataset, 'glassPopoverHold')) return
      this.#popup.dismiss('close')
    }
    trigger.addEventListener('focusout', this.#focusout)
    trigger.addEventListener('keydown', this.#triggerKey)
    trigger.addEventListener('click', onTrigger)
    element.addEventListener('click', onClick)
    element.addEventListener('focusout', this.#focusout)
    element.addEventListener('keydown', this.#keydown)
    this.#offs.push(
      () => {
        trigger.removeEventListener('focusout', this.#focusout)
        trigger.removeEventListener('keydown', this.#triggerKey)
        trigger.removeEventListener('click', onTrigger)
      },
      () => {
        element.removeEventListener('click', onClick)
        element.removeEventListener('focusout', this.#focusout)
        element.removeEventListener('keydown', this.#keydown)
      },
    )
  }

  /** Focus that goes somewhere else on the page closes it, from the popover as it does a menu, and from the trigger. */
  readonly #focusout = (event: FocusEvent): void => {
    const next = event.relatedTarget
    if (!this.#popup.open || this.#options.closeOnOutsidePress === false || !(next instanceof Node)) return
    if (this.#element.contains(next) || this.#options.trigger.contains(next)) return
    // (Once focus is there: on its way out it is nowhere, and a popover that closes then would fetch it back.)
    const landed = (): void => {
      this.#popup.dismiss('outside')
    }
    next.addEventListener('focusin', landed, { once: true })
    // (Wherever focus lands next, there or elsewhere, this one is over.)
    this.#element.ownerDocument.addEventListener(
      'focusin',
      () => {
        next.removeEventListener('focusin', landed)
      },
      { once: true },
    )
  }

  /** Tab on the trigger goes into the open popover, wherever that stands in the page. */
  readonly #triggerKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab' || event.shiftKey || event.defaultPrevented || !this.#popup.open) return
    event.preventDefault()
    ;(tabbables(this.#element)[0] ?? this.#element).focus()
  }

  /**
   * Shift+Tab at its start goes back to the trigger, and the popover stays open, as the original's does. Tab at its end
   * leaves it, and so closes it (the focus then goes on from the trigger).
   */
  readonly #keydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab' || event.defaultPrevented) return
    const nodes = tabbables(this.#element)
    const active = this.#element.ownerDocument.activeElement
    if (event.shiftKey) {
      if (active !== nodes[0] && active !== this.#element) return
      event.preventDefault()
      this.#options.trigger.focus()
    } else if (this.#options.closeOnOutsidePress !== false && (nodes.length === 0 || active === nodes.at(-1)))
      this.#popup.dismiss('outside')
  }

  /** Takes a name it wrote off again. */
  #unname(attribute: string): void {
    for (const undo of this.#named.get(attribute)?.undo.toReversed() ?? []) undo()
    this.#named.delete(attribute)
  }

  /** Names and describes the popover from its title and description, as they are now (each time it opens). */
  #name(): void {
    for (const [part, attribute] of [
      ['title', 'aria-labelledby'],
      ['description', 'aria-describedby'],
    ] as const) {
      const node = this.#element.querySelector<HTMLElement>(`[data-glass-popover-${part}]`)
      const written = this.#named.get(attribute)
      // A name the page wrote stays. One this wrote is written again when the title is another element by now.
      if (written === undefined ? this.#element.hasAttribute(attribute) : written.node === node) continue
      this.#unname(attribute)
      if (node === null) continue
      const undo: (() => void)[] = []
      const id = ensureId(node, `popover-${part}`, undo)
      undo.push(setAttribute(this.#element, attribute, id))
      this.#named.set(attribute, { node, undo })
    }
  }
}

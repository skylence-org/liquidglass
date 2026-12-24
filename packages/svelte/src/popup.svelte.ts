import type { GlassTempo } from '@skylence-ai/liquidglass'
import { getContext, setContext, untrack } from 'svelte'
import type { Attachment } from 'svelte/attachments'

import { made, stable, type Given } from './made.svelte.js'
import type { PopupChange, PopupContentProps } from './popups.js'

/** How a menu was opened, which says where focus lands: the first item, the last, or the menu itself. */
type Focus = 'first' | 'last' | 'content'

/** What a popup's root knows and does. */
type Root = {
  open(): boolean
  /** It wants to open or close: its owner's to take. */
  ask(open: boolean, details: PopupChange): void
  tempo(): GlassTempo | undefined
  over?(): 'edge' | 'center' | undefined
  from?(): 'top' | 'bottom' | undefined
}

/** What the parts of a popup share. */
export class Popup {
  readonly id: string
  readonly #given: Root
  /** The trigger's element, once it is mounted (it may be mounted again later, and the popup follows it). */
  trigger = $state.raw<HTMLElement | null>(null)
  /** Where focus goes when the trigger opens a menu (a key opens it on an item). */
  focus: Focus = 'content'

  constructor(id: string, given: Root) {
    this.id = id
    this.#given = given
  }

  get open(): boolean {
    return this.#given.open()
  }

  /** The popup's own tempo. */
  get tempo(): GlassTempo | undefined {
    return this.#given.tempo()
  }

  /** The menu's `over`: it lies over its button. */
  get over(): 'edge' | 'center' | undefined {
    return this.#given.over?.()
  }

  /** The menu's `from`: which way it comes into place over its button. */
  get from(): 'top' | 'bottom' | undefined {
    return this.#given.from?.()
  }

  /** The trigger's press is the owner's to answer: the core only asks. */
  toggle(open: boolean, focus: Focus = 'content'): false {
    this.focus = focus
    this.#given.ask(open, { reason: 'trigger' })
    return false
  }

  /** The visitor asked to close it; false when its owner keeps it open. */
  dismiss({ reason }: PopupChange): false | undefined {
    this.#given.ask(false, { reason })
    return this.open ? false : undefined
  }
}

/** A context for the popups of one kind; its reader throws outside of one. */
function kind(name: string): { share: (popup: Popup) => void; around: () => Popup } {
  const key = Symbol(name)
  return {
    share: (popup) => {
      setContext(key, popup)
    },
    around: () => {
      const popup = getContext<Popup | undefined>(key)
      if (popup === undefined) throw new Error(`A ${name} part must be inside a ${name}.`)
      return popup
    },
  }
}
export const popovers: ReturnType<typeof kind> = kind('GlassPopover')
export const menus: ReturnType<typeof kind> = kind('GlassMenu')

type Setup = Pick<
  PopupContentProps,
  | 'tint'
  | 'blur'
  | 'optics'
  | 'live'
  | 'tier'
  | 'side'
  | 'align'
  | 'sideOffset'
  | 'alignOffset'
  | 'closeOnEscape'
  | 'closeOnOutsidePress'
> & {
  backdrop: Exclude<PopupContentProps['backdrop'], null>
  over: 'edge' | 'center' | undefined
  from: 'top' | 'bottom' | undefined
  loop?: boolean | undefined
}
type Pane = { show(focus: Focus): void; close(): void; destroy(): void }

/**
 * The core popup on an element, for as long as it is mounted and has a trigger: `{@attach pane()}`. It is shown and
 * closed with `popup.open`, and made again when what `setup` says changes. One made again while it is open gives focus
 * back to the control inside that had it. Call it while a component is set up.
 */
export function paneOf(
  popup: Popup,
  setup: () => Setup,
  make: (node: HTMLElement, options: Given<Setup> & { trigger: HTMLElement }) => Pane,
): () => Attachment<HTMLElement> | undefined {
  const options = stable(() => ({ ...setup(), trigger: popup.trigger ?? undefined }))
  let pane: Pane | null = null
  let kept: Element | null = null
  $effect(() => {
    if (popup.open) untrack(() => pane?.show(popup.focus))
    else pane?.close()
  })
  /** The popup on its element, once there is a trigger to lie against. */
  const attach = (now: ReturnType<typeof options>, trigger: HTMLElement): Attachment<HTMLElement> => {
    return (host) =>
      made(
        now,
        (node, given) => {
          const it = make(node, { ...given, trigger })
          if (popup.open) it.show(popup.focus)
          if (kept instanceof HTMLElement && node.contains(kept)) kept.focus({ preventScroll: true })
          return it
        },
        (it) => {
          pane = it
          const { activeElement } = host.ownerDocument
          kept = it === null && host.contains(activeElement) ? activeElement : null
        },
      )(host)
  }
  return () => {
    const now = options()
    return now.trigger && attach(now, now.trigger)
  }
}

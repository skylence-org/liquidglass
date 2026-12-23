import {
  booleanAttribute,
  computed,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  input,
  output,
  signal,
  type Signal,
} from '@angular/core'
import type { Dismissal, OverlayReason } from '@skylence-ai/liquidglass'

import { uniqueId } from './field.ts'
import { optionalBoolean } from './glass-on-host.ts'
import { once, type Shows } from './made.ts'

/** Why the dialog is opening or closing: the trigger, or one of the ways a visitor closes it. */
export type GlassDialogReason = 'trigger' | OverlayReason

export type GlassDialogChange = {
  /** Whether it is to be open. */
  open: boolean
  reason: GlassDialogReason
  /** The `value` of the close part that answered it, or ''. */
  returnValue: string
}

/**
 * A dialog made of glass, after Liquid Glass UI's GlassDialog: a pane of card glass frosted further that rises in the
 * middle of the page over a dim, laid out as the Alerts page of Apple's Human Interface Guidelines. A real
 * `<dialog>`: the browser gives the top layer, the inert page and the focus trap, and the core adds the held scroll,
 * Escape, Command-Period and the press outside (createDialog). Open it with the trigger, `[(open)]` or `defaultOpen`.
 * This holds its parts together and has no element of its own: put it on an `<ng-container>`.
 *
 *     <ng-container lgGlassDialog>
 *       <button lgGlassButton lgGlassDialogTrigger>Rename</button>
 *       <dialog lgGlassDialogContent>
 *         <h2 lgGlassDialogTitle>Rename Board</h2>
 *         <p lgGlassDialogDescription>Everyone on the team will see the new name.</p>
 *         <div lgGlassDialogFooter>
 *           <button lgGlassDialogClose>Cancel</button>
 *           <button lgGlassDialogClose variant="solid">Save</button>
 *         </div>
 *       </dialog>
 *     </ng-container>
 */
@Directive({ selector: '[lgGlassDialog]' })
export class GlassDialog implements Shows {
  /** Whether it is open, for a dialog its owner keeps (`[(open)]`). */
  readonly open = input(undefined, { transform: optionalBoolean })
  /** Whether it starts open, for one of its own. */
  readonly defaultOpen = input(false, { transform: booleanAttribute })
  /** It wants to open or close: the trigger, Escape, Command-Period, a press outside, a close part, a form. */
  readonly openChange = output<boolean>()
  /** The same, with why and with the `value` of the close part that answered. */
  readonly openChangeDetails = output<GlassDialogChange>()
  /**
   * `true` (the default): over the page, in the top layer, the page inert and held still. `false`: beside the page,
   * nothing dimmed. `'trap-focus'`: the page stays live, Tab stays inside, the page is dimmed (pair it with `inline`).
   */
  readonly modal = input<boolean | 'trap-focus'>(true)
  /**
   * An alert dialog, for a question that must be answered ("Delete this board?"): always modal, a press outside does
   * not close it, the pane is narrower, and focus starts on its first Close part, the least destructive answer.
   */
  readonly alert = input(false, { transform: booleanAttribute })

  readonly #start = once(() => this.defaultOpen())
  /** What the visitor made of it, in a dialog of its own. */
  readonly #own = signal<boolean | null>(null)
  /** Whether it is open now. */
  readonly shown = computed(() => this.open() ?? this.#own() ?? this.#start())
  /** How it stands to the page: an alert is always over it. */
  readonly over = computed(() => (this.alert() ? true : this.modal()))
  readonly #made = uniqueId('dialog')
  readonly #named = signal<Signal<string | undefined> | null>(null)
  /** The id of its pane: the pane's own, else one made here. */
  readonly paneId = computed(() => this.#named()?.() ?? this.#made)
  readonly #life = inject(DestroyRef)
  readonly #place = inject<ElementRef<Node>>(ElementRef).nativeElement
  /** The element that opens it, once it is there. */
  trigger: HTMLElement | null = null
  /** The value of the close part that answered it last. */
  answer = ''

  /** The pane is there, with this `id` of its own. */
  take(id: Signal<string | undefined>): void {
    this.#named.set(id)
  }

  /** That pane has gone. */
  leave(id: Signal<string | undefined>): void {
    this.#named.update((last) => (last === id ? null : last))
  }

  here(): boolean {
    return this.#place.isConnected
  }

  left(): void {
    if (this.open() === undefined && this.shown()) this.change(false, 'hidden', '')
  }

  /** The trigger asks to open, or a part to close. */
  change(open: boolean, reason: GlassDialogReason, returnValue: string): void {
    this.answer = returnValue
    if (this.open() === undefined) this.#own.set(open)
    this.openChange.emit(open)
    // (Its owner may have taken it away on hearing that, and then there is nobody left to tell.)
    if (!this.#life.destroyed) this.openChangeDetails.emit({ open, reason, returnValue })
  }

  /** The visitor asked to close it; false keeps it open (the owner of a controlled dialog closes it). */
  dismiss({ reason, returnValue }: Dismissal): boolean | undefined {
    const controlled = this.open() !== undefined
    this.change(false, reason, returnValue)
    return controlled ? false : undefined
  }
}

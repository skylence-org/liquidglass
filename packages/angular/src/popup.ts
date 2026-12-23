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
} from '@angular/core'
import type { GlassTempo, OverlayReason } from '@skylence-ai/liquidglass'

import { uniqueId } from './field.ts'
import { optionalBoolean } from './glass-on-host.ts'
import { once, type Shows } from './made.ts'

/** Why a popup is opening or closing: the trigger, or one of the ways a visitor closes it (a choice in a menu is `close`). */
export type PopupReason = 'trigger' | OverlayReason

export type PopupChange = {
  /** Whether it is to be open. */
  open: boolean
  reason: PopupReason
}

/** What a popover and a menu share: whether they are open, their owner's to say or their own, and what their parts share. */
@Directive()
export abstract class Popup implements Shows {
  /** Whether it is open, for a popup its owner keeps (`[(open)]`). */
  readonly open = input(undefined, { transform: optionalBoolean })
  /** Whether it starts open, for one of its own. */
  readonly defaultOpen = input(false, { transform: booleanAttribute })
  /** It wants to open or close: the trigger, Escape, Command-Period, a press outside, a close part or a choice. */
  readonly openChange = output<boolean>()
  /** The same, with why. */
  readonly openChangeDetails = output<PopupChange>()
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  readonly tempo = input<GlassTempo>()

  readonly #start = once(() => this.defaultOpen())
  /** What the visitor made of it, in a popup of its own. */
  readonly #own = signal<boolean | null>(null)
  /** Whether it is open now. */
  readonly shown = computed(() => this.open() ?? this.#own() ?? this.#start())
  /** The id of its content. */
  readonly contentId = uniqueId('popup')
  readonly #life = inject(DestroyRef)
  readonly #place = inject<ElementRef<Node>>(ElementRef).nativeElement
  readonly #trigger = signal<HTMLElement | null>(null)
  /** The element it lies against, once it is there (it may be taken away and made again, and the popup follows it). */
  readonly trigger = this.#trigger.asReadonly()

  take(trigger: HTMLElement): void {
    this.#trigger.set(trigger)
  }

  leave(trigger: HTMLElement): void {
    this.#trigger.update((last) => (last === trigger ? null : last))
  }

  here(): boolean {
    return this.#place.isConnected
  }

  left(): void {
    if (this.open() === undefined && this.shown()) this.change(false, 'hidden')
  }

  /** The trigger asks to open or close it. */
  change(open: boolean, reason: PopupReason): void {
    if (this.open() === undefined) this.#own.set(open)
    this.openChange.emit(open)
    // (Its owner may have taken it away on hearing that, and then there is nobody left to tell.)
    if (!this.#life.destroyed) this.openChangeDetails.emit({ open, reason })
  }

  /** The visitor asked to close it; false keeps it open (the owner of a controlled popup closes it). */
  dismiss(reason: PopupReason): false | undefined {
    const controlled = this.open() !== undefined
    this.change(false, reason)
    return controlled ? false : undefined
  }
}

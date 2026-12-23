import {
  afterRenderEffect,
  booleanAttribute,
  computed,
  Directive,
  DOCUMENT,
  inject,
  input,
  output,
} from '@angular/core'
import {
  createToaster,
  type GlassOptics,
  type GlassTier,
  type GlassToaster as Toaster,
  type GlassToasterOptions,
  type GlassToasterSettings,
  type ToastLabels,
} from '@skylence-ai/liquidglass'

import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { given, made } from './made.ts'
import { stand } from './toast.ts'

/**
 * A stack of glass toasts at one corner or edge of the screen. Put it on an `<ng-container>`, once, near the
 * root of the app; `toast()` then shows a toast from anywhere. It renders nothing itself: the stack stands in
 * the top layer (`container`, the page's body by default). A toast is card glass over whatever
 * lies behind it: the css tier, or webgl2 where you pass a `backdrop`. Its look before the glass
 * draws, and where it cannot, comes from `glass.css` (`data-glass-toast`). The stack opens into a
 * list when it is pressed or focused (`[(expanded)]` makes it yours), timers wait while the pointer or
 * the focus is on it, a toast is swiped away towards its edge, and each is a live region (`status`,
 * or `alert` for an error or a warning). `labels` puts the words in the page's language.
 */
@Directive({ selector: '[lgGlassToaster]' })
export class GlassToaster {
  /** Where the stack goes in the document (default its body). Another container is another stack. */
  readonly container = input<HTMLElement>()
  /** The edge it stands on (default `top`). */
  readonly side = input<GlassToasterOptions['side']>()
  /** Where along that edge (default `end`: the top right corner). */
  readonly align = input<GlassToasterOptions['align']>()
  /** How far it keeps from the edges of the screen, in px (default 16). */
  readonly offset = input(undefined, { transform: optionalNumber })
  /** How many toasts show at once; the rest wait for room (default 3). */
  readonly maxVisible = input(undefined, { transform: optionalNumber })
  /** The default time a toast stays, in ms (default 5000). */
  readonly duration = input(undefined, { transform: optionalNumber })
  /** Whether the stack is an open list, for one its owner keeps (`[(expanded)]`). */
  readonly expanded = input(undefined, { transform: optionalBoolean })
  /** Whether it starts open, for a stack of its own. */
  readonly defaultExpanded = input(false, { transform: booleanAttribute })
  readonly expandedChange = output<boolean>()
  /** A name shown at the start of the open list's header. */
  readonly title = input<string>()
  /** The words the toaster says that are not yours. */
  readonly labels = input<ToastLabels>()
  /** The key that moves the focus into the stack (default `F6`), or `null` for none. */
  readonly shortcut = input<string | null>()
  /** Whether the page leans in towards a toast as it arrives and ripples as it lets go (default true). */
  readonly gather = input(undefined, { transform: optionalBoolean })
  readonly tint = input(undefined, { transform: optionalNumber })
  readonly blur = input(undefined, { transform: optionalNumber })
  readonly optics = input<GlassOptics>()
  /** The picture under the toasts (webgl2 tier): an image or canvas, or an `ElementRef` to it. */
  readonly backdrop = input<GlassBackdrop>()
  readonly live = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier>()

  readonly #settings = computed((): GlassToasterSettings =>
    given({
      side: this.side(),
      align: this.align(),
      offset: this.offset(),
      maxVisible: this.maxVisible(),
      duration: this.duration(),
      expanded: this.expanded(),
      title: this.title(),
      labels: this.labels(),
      shortcut: this.shortcut(),
      gather: this.gather(),
      tint: this.tint(),
      blur: this.blur(),
      optics: this.optics(),
      backdrop: sourceOf(this.backdrop()),
      live: this.live(),
      tier: this.tier(),
    }),
  )

  constructor() {
    const { body } = inject(DOCUMENT)
    // Another container is another stack; every other setting reaches the one that stands, and its toasts stay.
    const toaster = made(
      () => this.container() ?? body,
      () => ({}),
      (container) => {
        const it = createToaster({
          ...this.#settings(),
          container,
          onExpandedChange: (open) => {
            this.expandedChange.emit(open)
          },
        })
        if (this.defaultExpanded() && this.expanded() === undefined) it.setExpanded(true)
        const gone = stand(it)
        return {
          configure: (now: Parameters<Toaster['configure']>[0]) => {
            it.configure(now)
          },
          destroy: () => {
            gone()
            it.destroy()
          },
        }
      },
    )
    // A setting that is no longer said is its default again.
    let told: GlassToasterSettings = {}
    afterRenderEffect(() => {
      const now = this.#settings()
      const unsaid = Object.fromEntries(Object.keys(told).map((name) => [name, undefined]))
      toaster()?.configure({ ...unsaid, ...now })
      told = now
    })
  }
}

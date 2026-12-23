import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
} from '@angular/core'
import { createDialog, type GlassOptics, type GlassTier } from '@skylence-ai/liquidglass'

import { GlassDialog } from './dialog.ts'
import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { made, showing } from './made.ts'

/**
 * The pane, in the middle of the page (of its frame with `inline`), and the dim behind it: put it on a `<dialog>`. 28rem
 * wide at most (20rem for an alert; a class or `--glass-dialog-width` for another), and never a scroll box itself (the
 * glass is drawn a little past its edge): long content scrolls in an element of its own inside. It is rendered closed
 * and shown by the browser when the dialog opens; beside the page (`[modal]="false"`) it is moved to the body while it
 * is open, out of any box that clips it.
 */
@Component({
  selector: 'dialog[lgGlassDialogContent]',
  host: {
    'data-glass-dialog': '',
    'data-glass-card': '',
    // The pane takes focus when nothing in it does.
    tabindex: '-1',
    '[attr.id]': 'dialog.paneId()',
    '[attr.data-glass-alert]': "dialog.alert() ? '' : null",
    '[attr.data-glass-inline]': "inline() ? '' : null",
    '[attr.role]': "dialog.alert() ? 'alertdialog' : null",
    '[attr.inline]': 'null',
    '[attr.dim]': 'null',
    '[attr.tint]': 'null',
    '[attr.blur]': 'null',
    '[attr.live]': 'null',
    '[attr.tier]': 'null',
  },
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassDialogContent {
  /** An id of your own, for the one the trigger names. */
  readonly id = input<string>()
  /** How dark the page goes behind it, 0 to 1 (default 0.3). */
  readonly dim = input(undefined, { transform: optionalNumber })
  /** The pane's tint (0 to 1, default 0.6). */
  readonly tint = input(undefined, { transform: optionalNumber })
  /** The pane's frost in CSS px, like `blur()` (default 10.25). */
  readonly blur = input(undefined, { transform: optionalNumber })
  /** Fine-tuning of the pane's glass, over the dialog's own. */
  readonly optics = input<GlassOptics>()
  /** The picture of the page behind the pane, or an `ElementRef` to it: with one, the pane draws on the webgl2 tier. */
  readonly backdrop = input<GlassBackdrop>()
  /** Redraw the backdrop on every frame, for a canvas that changes. */
  readonly live = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier>()
  /** Keeps the dialog and its dim inside the positioned box around it (an app preview) instead of over the page; not modal. */
  readonly inline = input(false, { transform: booleanAttribute })
  /** Escape and Command-Period ask to close (default true). */
  readonly closeOnEscape = input(undefined, { transform: optionalBoolean })
  /** A press on the dim asks to close (default true; an alert never). */
  readonly closeOnOutsidePress = input(undefined, { transform: optionalBoolean })

  protected readonly dialog = inject(GlassDialog)

  constructor() {
    const { dialog } = this
    dialog.take(this.id)
    const { body } = inject(DOCUMENT)
    const element = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement
    const pane = made(
      () => element,
      () => ({
        alert: dialog.alert(),
        modal: dialog.over(),
        inline: this.inline(),
        portal: this.inline() || dialog.over() === true ? undefined : body,
        dim: this.dim(),
        tint: this.tint(),
        blur: this.blur(),
        optics: this.optics(),
        backdrop: sourceOf(this.backdrop()),
        live: this.live(),
        tier: this.tier(),
        closeOnEscape: this.closeOnEscape(),
        closeOnOutsidePress: this.closeOnOutsidePress(),
      }),
      (node, options) =>
        createDialog(node, {
          ...options,
          ignore: () => (dialog.trigger === null ? [] : [dialog.trigger]),
          onDismiss: (dismissal) => dialog.dismiss(dismissal),
        }),
    )
    // Destroyed while it is open in the body, the glass package puts the pane back where it stood, which is no longer
    // Angular's to take away.
    inject(DestroyRef).onDestroy(() => {
      dialog.leave(this.id)
      element.remove()
    })
    showing(dialog, pane, (now) => {
      now.close(dialog.answer)
    })
  }
}

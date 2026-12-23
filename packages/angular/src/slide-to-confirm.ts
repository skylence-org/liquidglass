import { NgTemplateOutlet } from '@angular/common'
import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  type TemplateRef,
} from '@angular/core'
import { createSlideToConfirm, type SlideSize } from '@skylence-ai/liquidglass'

import { optionalBoolean, optionalNumber } from './glass-on-host.ts'
import { hostElement, made, once } from './made.ts'

/**
 * A slide to confirm made of glass, after Liquid Glass UI's GlassSlideToConfirm: put it on a `<div>`, and drag the thumb
 * to the end to run one deliberate action; let go early and it springs back. A native range input inside it takes focus,
 * the keys (arrows in tenths, Home, End, a held Space or Enter) and the accessibility tree. `confirm` may return a
 * promise: the track stays pending until it settles. The markup is built by the glass once it is on the page; until then
 * (and without a script) the instruction is its text. The label is an input, not the element's content: the glass
 * writes it.
 *
 *     <div lgGlassSlideToConfirm label="Slide to send $240" [confirm]="send"></div>
 */
@Component({
  selector: 'div[lgGlassSlideToConfirm]',
  imports: [NgTemplateOutlet],
  host: {
    'data-glass-slide-confirm': '',
    '[attr.data-glass-size]': 'size()',
    '[attr.label]': 'null',
    '[attr.threshold]': 'null',
    '[attr.hint]': 'null',
    '[attr.shimmer]': 'null',
    '[attr.size]': 'null',
    '[attr.color]': 'null',
    '[attr.ink]': 'null',
    '[attr.fill]': 'null',
    '[attr.mirror]': 'null',
    '[attr.disabled]': 'null',
    '[attr.tier]': 'null',
  },
  // (No space between the two: the text is the slider's name.)
  template:
    '{{ first() }}@if (custom(); as icon) {<span data-glass-slide-icon=""><ng-container [ngTemplateOutlet]="icon" /></span>}',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassSlideToConfirm {
  /** The instruction (text), written in the track and used as the slider's name: "Slide to send $240". */
  readonly label = input.required<string>()
  /**
   * Runs once the thumb reaches the end. Return a promise to stay pending until it settles. It is called bare: give it
   * an arrow function.
   */
  readonly confirm = input.required<() => unknown>()
  /** What `confirm` threw or rejected with; the thumb springs back to the start. */
  readonly confirmError = output<unknown>()
  /** Written beside the spinner while `confirm` runs. */
  readonly pendingLabel = input<string>()
  /** Written beside the check once it succeeds. */
  readonly successLabel = input<string>()
  /** Replaces the instruction after a failure, until the next slide. */
  readonly errorLabel = input<string>()
  /** Share of the track the thumb must pass before letting go confirms. The end itself confirms without letting go. Default 0.9. */
  readonly threshold = input(undefined, { transform: optionalNumber })
  /** Milliseconds after a success before the track opens again. 0 (the default) stays confirmed. */
  readonly resetAfter = input(undefined, { transform: optionalNumber })
  /** Nudge the thumb every few seconds until it has been touched. Default true. */
  readonly hint = input(undefined, { transform: optionalBoolean })
  /** The label is dim and a band of light crosses it again and again. false leaves the label plain. Default true. */
  readonly shimmer = input(undefined, { transform: optionalBoolean })
  /** The thumb's idle icon, a template (default: a chevron). It fades to the check instead of bending into it. It is read once, as the slide is made. */
  readonly icon = input<TemplateRef<unknown>>()
  /** The track's height: `sm` 40, `md` 48 (the default), `lg` 56 or `xl` 96 px. */
  readonly size = input<SlideSize>('md')
  /** The fill the thumb pulls behind it, and the success: a hex, rgb() or named colour. Default #3291FF. */
  readonly color = input<string>()
  /** The text and icon colour on the fill. Default white. */
  readonly ink = input<string>()
  /** false leaves the track bare: the thumb pulls no fill behind it, and `color` colours the success alone. */
  readonly fill = input(undefined, { transform: optionalBoolean })
  /** The held thumb's rim mirrors the page around the track: a colourful neighbour lights the rim that faces it, and the icon glows. Default false. */
  readonly mirror = input(undefined, { transform: optionalBoolean })
  readonly disabled = input(false, { transform: booleanAttribute })
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  readonly tier = input<'css' | 'webgl2'>()

  /** The glass builds its markup in place of what is written here: Angular only puts the first text and icon there. */
  protected readonly first = once(() => this.label())
  protected readonly custom = once(() => this.icon())

  constructor() {
    const slide = made(
      hostElement(),
      () => ({ size: this.size(), tier: this.tier() }),
      (node, options) => {
        // (An icon of yours is a child of the element that the glass moves into the thumb.)
        const icon = node.querySelector<HTMLElement>(':scope > [data-glass-slide-icon]')
        return createSlideToConfirm(node, {
          ...options,
          ...(icon === null ? {} : { icon }),
          // Read as the thumb arrives, not as the glass was made.
          onConfirm: () => this.confirm()(),
          onConfirmError: (error) => {
            this.confirmError.emit(error)
          },
        })
      },
    )
    // Everything but what the glass is built from: told as it changes.
    afterRenderEffect(() => {
      slide()?.set({
        text: this.label(),
        pendingLabel: this.pendingLabel(),
        successLabel: this.successLabel(),
        errorLabel: this.errorLabel(),
        threshold: this.threshold(),
        resetAfter: this.resetAfter(),
        hint: this.hint(),
        shimmer: this.shimmer(),
        color: this.color(),
        ink: this.ink(),
        fill: this.fill(),
        mirror: this.mirror(),
        disabled: this.disabled(),
      })
    })
  }
}

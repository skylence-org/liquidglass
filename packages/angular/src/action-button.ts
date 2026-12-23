import {
  afterRenderEffect,
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core'
import {
  createActionButton,
  type GlassActionButtonOptions,
  type GlassActionSweep,
  type GlassMaterial,
  type GlassTier,
} from '@skylence-ai/liquidglass'

import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { made, once } from './made.ts'

/**
 * A button for one async action, after Liquid Glass UI's GlassActionButton: put it on a real `<button>`
 * (type `button` unless you say otherwise), which is the glass itself. Press it and `action` runs; return
 * its promise and the button stays pending (a spinner, `pendingLabel`, `aria-busy`) until it
 * settles, then shows `successLabel` with a check and swells once, lit at its centre. A
 * failure puts the idle label back (`errorLabel` in its place until the next press) and is given to
 * `actionError`. `resetAfter` (ms) goes back to idle after a success; a new `resetKey` does it on demand.
 * It answers the pointer and the keys once it draws on the webgl2 tier (clear glass from a `backdrop`,
 * tinted glass with none), and is plain CSS before that and where that cannot draw (`glass.css`,
 * `data-glass-action-button`). `sweep` turns the page on a success: the page leans in while the action
 * runs, a band of colour crosses the screen, and the success (with your `change`) lands behind it. The
 * droplet beside the label splits off at rest and melts in while it runs, on the same glass. Its icon is an
 * arrow, or a child with the `lgIcon` attribute. The label is an input, not the button's content: the glass writes it
 * letter by letter.
 */
@Component({
  selector: 'button[lgGlassActionButton]',
  host: {
    'data-glass': '',
    'data-glass-button': '',
    'data-glass-action-button': '',
    // What the glass package keeps from here on.
    'data-state': 'idle',
    'data-glass-droplet': 'apart',
    '[attr.data-glass-size]': 'size()',
    '[attr.data-glass-material]': "material() === 'tinted' ? 'tinted' : null",
    '[attr.type]': 'type()',
    '[attr.label]': 'null',
    '[attr.size]': 'null',
    '[attr.material]': 'null',
    '[attr.tier]': 'null',
    '[attr.sweep]': 'null',
  },
  template: `
    <span aria-hidden="true" data-glass-label="">
      <span data-glass-sizer="">{{ first() }}</span>
      <span data-glass-text="">{{ first() }}</span>
    </span>
    <span aria-hidden="true" data-glass-spacer=""></span>
    <span aria-hidden="true" data-glass-drop="">
      <span data-glass-icon="">
        <ng-content select="[lgIcon]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="M4 12h14" />
            <path d="m11 5 7 7-7 7" />
          </svg>
        </ng-content>
      </span>
      <span data-glass-spinner="">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2.5"
          data-glass-spin=""
          aria-hidden="true"
        >
          <path d="M21 12a9 9 0 1 1-6.22-8.56" />
        </svg>
      </span>
      <span data-glass-check="">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2.5"
          aria-hidden="true"
        >
          <path data-glass-draw="" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      </span>
    </span>
    <span data-glass-name="">{{ first() }}</span>
    <span role="status" data-glass-status=""></span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassActionButton {
  /** The idle label (text), and the button's accessible name. */
  readonly label = input.required<string>()
  /** Runs on press. Return a promise to stay pending until it settles. It is called bare: give it an arrow function. */
  readonly action = input.required<() => unknown>()
  /** What `action` threw or rejected with; the button is back at idle. */
  readonly actionError = output<unknown>()
  /** Height 32, 40 or 48 px, with its padding and type. Default `md`. */
  readonly size = input<NonNullable<GlassActionButtonOptions['size']>>('md')
  /** The button's type. Default `button`, so it submits no form unless you say so. */
  readonly type = input<'button' | 'submit' | 'reset'>('button')
  /** Label while the action runs. Default: the idle label. */
  readonly pendingLabel = input<string>()
  /** Label after it succeeds. Default: the idle label. */
  readonly successLabel = input<string>()
  /** Replaces the idle label after a failure, until the next press. Default: the idle label. */
  readonly errorLabel = input<string>()
  /** Milliseconds after a success before the button goes back to idle. 0 (default) stays. */
  readonly resetAfter = input(undefined, { transform: optionalNumber })
  /** Change it to return to idle: the button stays in place, and a running action's result is dropped. */
  readonly resetKey = input<unknown>()
  /**
   * Turns the page on a success: `true` is the band alone, an object takes a `change` of the page and the band's
   * look. What `change` writes to a signal is on the page when it returns, or once its promise settles.
   */
  readonly sweep = input(undefined, {
    transform: (value: boolean | '' | GlassActionSweep | undefined) => (value === '' ? true : value),
  })
  readonly refraction = input(undefined, { transform: optionalNumber })
  readonly bevel = input(undefined, { transform: optionalNumber })
  readonly tint = input(undefined, { transform: optionalNumber })
  readonly material = input<GlassMaterial | undefined>()
  /** The image or canvas under the button, an `ElementRef` to it, or a selector, as GlassButton's. */
  readonly backdrop = input<GlassBackdrop | string>()
  readonly live = input(undefined, { transform: optionalBoolean })
  /** Follow a pointer that holds it and drags away. Default true. */
  readonly pull = input(undefined, { transform: optionalBoolean })
  /** The highest tier to use. */
  readonly tier = input<GlassTier | undefined>()

  /** The glass package writes the label from here on, letter by letter: Angular only puts the first one there. */
  protected readonly first = once(() => this.label())
  readonly #app = inject(ApplicationRef)

  constructor() {
    const element = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement
    const button = made(
      () => element,
      () => {
        const backdrop = this.backdrop()
        return {
          size: this.size(),
          refraction: this.refraction(),
          bevel: this.bevel(),
          tint: this.tint(),
          material: this.material(),
          backdrop: typeof backdrop === 'string' ? backdrop : sourceOf(backdrop),
          live: this.live(),
          pull: this.pull(),
          tier: this.tier(),
        }
      },
      (node, options) =>
        createActionButton(node, {
          ...options,
          // Read as the button is pressed, not as it was made.
          onAction: () => this.action()(),
          onActionError: (error) => {
            this.actionError.emit(error)
          },
        }),
    )
    // What the button says besides what its glass is made of: told as it changes.
    afterRenderEffect(() => {
      button()?.set({
        label: this.label(),
        pendingLabel: this.pendingLabel(),
        successLabel: this.successLabel(),
        errorLabel: this.errorLabel(),
        resetAfter: this.resetAfter(),
        sweep: this.#rendered(this.sweep()),
      })
    })
    let last: { key: unknown } | null = null
    afterRenderEffect(() => {
      const key = this.resetKey()
      if (last !== null && !Object.is(last.key, key)) button()?.reset()
      last = { key }
    })
  }

  /** The page's turn with a `change` of the owner's own: what it changed is rendered before the turn goes on. */
  #rendered(sweep: boolean | GlassActionSweep | undefined): boolean | GlassActionSweep | undefined {
    if (typeof sweep !== 'object' || sweep.change === undefined) return sweep
    const { change } = sweep
    return {
      ...sweep,
      change: () => {
        const turned = change()
        this.#app.tick()
        if (!(turned instanceof Promise)) return turned
        return turned.then((value: unknown) => {
          this.#app.tick()
          return value
        })
      },
    }
  }
}

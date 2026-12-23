import { booleanAttribute, computed, Directive, inject, input, type Signal } from '@angular/core'
import type { GlassMaterial, GlassTier } from '@skylence-ai/liquidglass'

import { GlassAccordion } from './accordion.ts'
import { optionalBoolean, optionalNumber, type GlassBackdrop } from './glass-on-host.ts'

/** The button in a control: the kit's glass button. (Not `disabled`: a disabled button drops focus to the page when the last step reaches the end.) */
export const CONTROL = `
  <button
    lgGlassButton
    [attr.aria-label]="ariaLabel() ?? label"
    [attr.aria-disabled]="dimmed() ? 'true' : null"
    [attr.inert]="shown() ? null : ''"
    [refraction]="refraction()"
    [bevel]="bevel()"
    [tint]="tint()"
    [material]="material()"
    [backdrop]="backdrop()"
    [live]="live()"
    [interactive]="interactive()"
    [pull]="pull()"
    [tier]="tier()"
    (click)="pressed($event)"
  >
    <ng-content>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path [attr.d]="path" />
      </svg>
    </ng-content>
  </button>
`

/**
 * What the up, down and close buttons share: a glass button in a `<span>`, which shows it only while a card is open and
 * carries its place on the page (class and style). What is inside the span replaces the icon. Its inputs are the button's.
 */
@Directive({
  host: {
    'data-glass-accordion-control': '',
    '[attr.data-shown]': "shown() ? '' : null",
    '[attr.aria-label]': 'null',
    '[attr.material]': 'null',
    '[attr.tier]': 'null',
  },
})
export abstract class AccordionControl {
  /** The button's accessible name, in the page's language. */
  readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' })
  readonly refraction = input(undefined, { transform: optionalNumber })
  readonly bevel = input(undefined, { transform: optionalNumber })
  readonly tint = input(undefined, { transform: optionalNumber })
  readonly material = input<GlassMaterial | undefined>()
  readonly backdrop = input<GlassBackdrop | string>()
  readonly live = input(undefined, { transform: optionalBoolean })
  readonly interactive = input(undefined, { transform: optionalBoolean })
  /** Follow a pointer that holds it and drags away. Default false. */
  readonly pull = input(false, { transform: booleanAttribute })
  /** The highest tier to use. */
  readonly tier = input<GlassTier | undefined>()

  protected readonly accordion = inject(GlassAccordion)
  protected readonly shown = computed(() => this.accordion.open().length > 0)
  protected abstract readonly label: string
  protected abstract readonly path: string
  /** Whether there is nowhere to go: the button is dimmed, and a press does nothing. */
  protected abstract readonly dimmed: Signal<boolean>

  protected pressed(event: MouseEvent): void {
    // A press on a dimmed button is nobody's.
    if (this.dimmed()) event.stopPropagation()
    else this.press(event)
  }

  protected abstract press(event: MouseEvent): void
}

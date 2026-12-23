import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  numberAttribute,
  viewChild,
  afterRenderEffect,
} from '@angular/core'
import { createCounter } from '@skylence-ai/liquidglass'

import { optionalBoolean } from './glass-on-host.ts'
import { made, once } from './made.ts'

/**
 * A number whose digits roll to their new value, each on a drum of 0 to 9, after Liquid Glass UI's
 * GlassCounter: put it on a `<span>`. Not glass: no renderer and no picture of the page, so it works
 * the same with WebGL2 off. The number is written with Intl.NumberFormat (`locales`, `format`), is on
 * the page before any script has run, and is read out as one text; the drums are hidden from the
 * accessibility tree. Under reduced motion the new number is simply there.
 */
@Component({
  selector: 'span[lgGlassCounter]',
  host: {
    'data-glass-counter-field': '',
    '[attr.value]': 'null',
    '[attr.follow]': 'null',
    '[attr.locales]': 'null',
  },
  template:
    '<span #reel data-glass-counter="" aria-hidden="true">{{ first() }}</span><span data-glass-counter-text="">{{ text() }}</span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassCounter {
  /** The number shown; its digits roll to each new one. */
  readonly value = input.required({ transform: numberAttribute })
  /** The drum turns the way the value went (a slider). Without it, always onward (a counter). */
  readonly follow = input(undefined, { transform: optionalBoolean })
  /** The language the number is written in, as Intl.NumberFormat takes it. Default: the reader's, so pass it for the same text on the server and in the browser. */
  readonly locales = input<Intl.LocalesArgument>()
  /** How the number is written, as Intl.NumberFormatOptions. */
  readonly format = input<Intl.NumberFormatOptions>()

  protected readonly text = computed(() => new Intl.NumberFormat(this.locales(), this.format()).format(this.value()))
  /** The number as text, there before any script. The drums take its place, and Angular never writes there again. */
  protected readonly first = once(() => this.text())
  protected readonly reel = viewChild.required<ElementRef<HTMLElement>>('reel')

  constructor() {
    const drums = made(
      () => this.reel().nativeElement,
      () => {
        const locales = this.locales()
        return {
          follow: this.follow(),
          // A locale is told by its name: one made in place (`new Intl.Locale('nl')`) says the same each time.
          locales: locales === undefined ? undefined : [locales].flat().map(String),
          format: this.format(),
        }
      },
      (node, options) => {
        // The drums start from this number, not from what drums before them left there.
        node.textContent = this.text()
        return createCounter(node, { ...options, value: this.value() })
      },
    )
    afterRenderEffect(() => {
      drums()?.show(this.value())
    })
  }
}

import { Directive, ElementRef, inject, input, Renderer2, type OnChanges } from '@angular/core'

/** Attributes by name. `true` writes one with no value (an `aria-` one says "true"); `false`, `null` and `undefined` write none. */
export type NativeAttributes = Readonly<Record<string, string | number | boolean | null | undefined>>

function textOf(name: string, value: NativeAttributes[string]): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'boolean' || name.startsWith('aria-')) return String(value)
  return value ? '' : null
}

/**
 * Writes a set of attributes on the native input inside a component, on the server too. One is written when it says
 * something else than the last time, so what the browser or the glass has made of it since stays.
 */
@Directive({ selector: 'input[lgAttributes]' })
export class AttributesDirective implements OnChanges {
  readonly lgAttributes = input.required<NativeAttributes>()
  readonly #element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement
  readonly #renderer = inject(Renderer2)
  #written: NativeAttributes = {}

  ngOnChanges(): void {
    const before = this.#written
    const now = this.lgAttributes()
    this.#written = now
    for (const name of new Set([...Object.keys(before), ...Object.keys(now)])) {
      const text = textOf(name, now[name])
      if (text === textOf(name, before[name])) continue
      if (text === null) this.#renderer.removeAttribute(this.#element, name)
      else this.#renderer.setAttribute(this.#element, name, text)
    }
  }
}

import { createCounter } from '@skylence-ai/liquidglass'
import { createEffect, createMemo, splitProps, untrack, type ComponentProps, type JSX } from 'solid-js'

import { useMade } from './made.ts'

export type GlassCounterProps = Omit<ComponentProps<'span'>, 'children'> & {
  /** The number shown; its digits roll to each new one. */
  value: number
  /** The drum turns the way the value went (a slider). Without it, always onward (a counter). */
  follow?: boolean | undefined
  /** The language the number is written in, as Intl.NumberFormat takes it. Default: the reader's, so pass it for the same text on the server and in the browser. */
  locales?: Intl.LocalesArgument | undefined
  /** How the number is written, as Intl.NumberFormatOptions. */
  format?: Intl.NumberFormatOptions | undefined
}

/**
 * A number whose digits roll to their new value, each on a drum of 0 to 9, after Liquid Glass UI's
 * GlassCounter. Not glass: no renderer and no picture of the page, so it works the same with WebGL2
 * off. The number is written with Intl.NumberFormat (`locales`, `format`), is on the page before
 * any script has run, and is read out as one text; the drums are hidden from the accessibility
 * tree. Under reduced motion the new number is simply there. Props other than those below go to the
 * outer span.
 */
export function GlassCounter(props: GlassCounterProps): JSX.Element {
  const [local, rest] = splitProps(props, ['value', 'follow', 'locales', 'format'])
  let reel: HTMLSpanElement | undefined
  let spoken: HTMLSpanElement | undefined
  const text = createMemo(() => new Intl.NumberFormat(local.locales, local.format).format(local.value))
  const drums = useMade(
    () => reel,
    () => ({
      follow: local.follow,
      // A locale is told by its name: one made in place (`new Intl.Locale('nl')`) says the same each time.
      locales: local.locales === undefined ? undefined : [local.locales].flat().map(String),
      format: local.format,
    }),
    (node, options) => {
      // The drums start from this number, not from what a server wrote there in another language.
      node.textContent = text()
      return createCounter(node, { ...options, value: local.value })
    },
  )
  createEffect(() => {
    drums()?.show(local.value)
  })
  // A server in another language wrote another text, which hydration leaves: the browser's own is said here.
  createEffect(() => {
    const now = text()
    if (spoken !== undefined && spoken.textContent !== now) spoken.textContent = now
  })
  return (
    <span data-glass-counter-field="" {...rest}>
      <span
        data-glass-counter=""
        aria-hidden="true"
        ref={(node) => {
          reel = node
        }}
      >
        {/* The number as text, there before any script. The drums take its place, and Solid never writes there again. */}
        {untrack(text)}
      </span>
      <span
        data-glass-counter-text=""
        ref={(node) => {
          spoken = node
        }}
      >
        {text()}
      </span>
    </span>
  )
}

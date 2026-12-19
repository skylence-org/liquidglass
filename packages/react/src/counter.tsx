import { createCounter, type GlassCounter as Drums } from '@skylence-ai/liquidglass'
import { useEffect, useRef, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

export type GlassCounterProps = Omit<ComponentPropsWithoutRef<'span'>, 'children'> & {
  /** The outer span's ref. */
  ref?: Ref<HTMLSpanElement> | undefined
  /** The number shown; its digits roll to each new one. */
  value: number
  /** The drum turns the way the value went (a slider). Without it, always onward (a counter). */
  follow?: boolean | undefined
  /** The language the number is written in, as Intl.NumberFormat takes it. Default: the reader's, so pass it for the same text on the server and in the browser. */
  locales?: Intl.LocalesArgument | undefined
  /** How the number is written, as Intl.NumberFormatOptions. */
  format?: Intl.NumberFormatOptions | undefined
}

/** The number on its drums. The drums are made again when `follow`, `locales` or `format` change (by what they say, not by the object). */
function useDrums(
  reel: { readonly current: HTMLSpanElement | null },
  number: { text: string; value: number },
  {
    follow,
    locales,
    format,
  }: { follow: boolean; locales: Intl.LocalesArgument | undefined; format: Intl.NumberFormatOptions | undefined },
): void {
  const drums = useRef<Drums | null>(null)
  const said = `${String(locales)}|${JSON.stringify(format)}`
  useEffect(() => {
    const node = reel.current
    // The drums start from this number, not from what a server wrote there in another language.
    if (node !== null) node.textContent = number.text
    const made = node === null ? null : createCounter(node, { follow, locales, format, value: number.value })
    drums.current = made
    return () => {
      drums.current = null
      made?.destroy()
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [reel, follow, said])
  useEffect(() => {
    drums.current?.show(number.value)
  })
}

/**
 * A number whose digits roll to their new value, each on a drum of 0 to 9, after Liquid Glass UI's
 * GlassCounter. Not glass: no renderer and no picture of the page, so it works the same with WebGL2
 * off. The number is written with Intl.NumberFormat (`locales`, `format`), is on the page before
 * any script has run, and is read out as one text; the drums are hidden from the accessibility
 * tree. Under reduced motion the new number is simply there. Props other than those below go to the
 * outer span.
 */
export function GlassCounter({
  value,
  follow = false,
  locales,
  format,
  ref,
  ...props
}: GlassCounterProps): ReactElement {
  const text = new Intl.NumberFormat(locales, format).format(value)
  const reel = useRef<HTMLSpanElement | null>(null)
  const spoken = useRef<HTMLSpanElement | null>(null)
  // What React puts in the drums, once: the number as text, there before any script. The drums take
  // its place, and React never writes there again (it would wipe them).
  const first = useRef(text).current
  useDrums(reel, { text, value }, { follow, locales, format })
  // A server in another language wrote another text, and React leaves it (suppressHydrationWarning): the browser's own is said here.
  useEffect(() => {
    if (spoken.current !== null && spoken.current.textContent !== text) spoken.current.textContent = text
  })
  return (
    <span data-glass-counter-field="" {...props} ref={ref}>
      <span data-glass-counter="" aria-hidden="true" ref={reel} suppressHydrationWarning>
        {first}
      </span>
      <span data-glass-counter-text="" ref={spoken} suppressHydrationWarning>
        {text}
      </span>
    </span>
  )
}

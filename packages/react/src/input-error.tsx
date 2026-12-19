import { createInputError, type GlassInputErrorOptions } from '@skylence-ai/liquidglass'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'

export type GlassInputErrorProps = Pick<GlassInputErrorOptions, 'match' | 'hideAfter' | 'onShownChange'> & {
  /** The message. Write it in the page's language. */
  children: ReactNode
  /** The anchor's class. */
  className?: string | undefined
}

/**
 * The message of a GlassInput that failed its check, as a pill under the field, after Liquid Glass
 * UI's GlassInputError. Put it right after the GlassInput, in the same parent: it takes no room (the
 * pill floats over what is below, as a tooltip does), its text stays in the page for screen readers
 * (the input is described by it) while the value is wrong, and `match` says which problem it is the
 * message for: a validity flag (`'valueMissing'`, `'typeMismatch'`…), `true` for an error of your own
 * (`aria-invalid` on the input), or none for any.
 */
export function GlassInputError({
  children,
  match,
  hideAfter,
  onShownChange,
  className,
}: GlassInputErrorProps): ReactElement {
  const anchor = useRef<HTMLDivElement | null>(null)
  // The latest callback, without making the pill again whenever the page writes it in place.
  const tell = useRef(onShownChange)
  tell.current = onShownChange
  useEffect(() => {
    const node = anchor.current
    const made =
      node === null
        ? null
        : createInputError(node, {
            ...(match === undefined ? {} : { match }),
            ...(hideAfter === undefined ? {} : { hideAfter }),
            onShownChange: (shown) => {
              tell.current?.(shown)
            },
          })
    return () => {
      made?.destroy()
    }
  }, [match, hideAfter])
  return (
    <div data-glass-error="" className={className} ref={anchor}>
      <span data-glass-error-text="">{children}</span>
    </div>
  )
}

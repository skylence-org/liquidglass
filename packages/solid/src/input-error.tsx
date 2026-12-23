import { createInputError, type GlassInputErrorOptions } from '@skylence-ai/liquidglass'
import type { JSX } from 'solid-js'

import { outside } from './field.ts'
import { useMade } from './made.ts'

export type GlassInputErrorProps = Pick<GlassInputErrorOptions, 'match' | 'hideAfter' | 'onShownChange'> & {
  /** The message. Write it in the page's language. */
  children: JSX.Element
  /** The anchor's class. */
  class?: string | undefined
}

/**
 * The message of a GlassInput that failed its check, as a pill under the field, after Liquid Glass
 * UI's GlassInputError. Put it right after the GlassInput, in the same parent: it takes no room (the
 * pill floats over what is below, as a tooltip does), its text stays in the page for screen readers
 * (the input is described by it) while the value is wrong, and `match` says which problem it is the
 * message for: a validity flag (`'valueMissing'`, `'typeMismatch'`…), `true` for an error of your own
 * (`aria-invalid` on the input), or none for any.
 */
export function GlassInputError(props: GlassInputErrorProps): JSX.Element {
  let anchor: HTMLDivElement | undefined
  useMade(
    () => anchor,
    () => ({ match: props.match, hideAfter: props.hideAfter }),
    (node, options) =>
      createInputError(node, {
        ...options,
        // The callback of the moment, without making the pill again when it is another.
        onShownChange: (shown) => {
          props.onShownChange?.(shown)
        },
      }),
  )
  return (
    <div
      data-glass-error=""
      {...outside({ class: props.class })}
      ref={(node) => {
        anchor = node
      }}
    >
      <span data-glass-error-text="">{props.children}</span>
    </div>
  )
}

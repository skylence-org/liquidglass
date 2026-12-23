import { createInputError, type GlassInputErrorOptions } from '@skylence-ai/liquidglass'
import { defineComponent, h, shallowRef } from 'vue'

import { useMade } from './made.ts'
import { carries, optional, type PropsOf } from './props.ts'

/**
 * The message of a GlassInput that failed its check, as a pill under the field, after Liquid Glass
 * UI's GlassInputError. Put it right after the GlassInput, in the same parent: it takes no room (the
 * pill floats over what is below, as a tooltip does), its text (the default slot) stays in the page
 * for screen readers (the input is described by it) while the value is wrong, and `match` says which
 * problem it is the message for: a validity flag (`'valueMissing'`, `'typeMismatch'`…), `true` for
 * an error of your own (`aria-invalid` on the input), or none for any.
 */
export const GlassInputError = defineComponent({
  name: 'GlassInputError',
  props: {
    match: optional<GlassInputErrorOptions['match']>([String, Boolean]),
    /** How long the pill stays, in ms; `0` keeps it while the value is wrong. Default 2000. */
    hideAfter: optional<number>(Number),
  },
  // `true` as a pill comes in, `false` as the last one starts to go.
  emits: { shownChange: carries<boolean>() },
  setup(props, { emit, slots }) {
    const anchor = shallowRef<HTMLDivElement | null>(null)
    useMade(
      anchor,
      () => ({ match: props.match, hideAfter: props.hideAfter }),
      (node, options) =>
        createInputError(node, {
          ...options,
          onShownChange: (shown) => {
            emit('shownChange', shown)
          },
        }),
    )
    return () =>
      h('div', { 'data-glass-error': '', ref: anchor }, [
        h('span', { 'data-glass-error-text': '' }, slots['default']?.()),
      ])
  },
})

export type GlassInputErrorProps = PropsOf<typeof GlassInputError>

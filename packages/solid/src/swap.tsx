import { createSwap } from '@skylence-ai/liquidglass'
import type { ComponentProps, JSX } from 'solid-js'

import { useMade } from './made.ts'

export type GlassSwapProps = ComponentProps<'span'>

/**
 * A label of your own that changes inside glass, as Liquid Glass UI's GlassSwap: when what it holds becomes something
 * else, plain text comes in letter by letter, each letter out of a blur and the dark, and anything else (an icon)
 * rises in as one piece out of a soft blur. Nothing plays for what was there from the start, nor under reduced
 * motion, and a screen reader has the new text at once and whole. GlassButton and GlassButtonGroupItem do this by
 * themselves. A `<span>`: every prop goes to it.
 */
export function GlassSwap(props: GlassSwapProps): JSX.Element {
  let element: HTMLSpanElement | undefined
  useMade(
    () => element,
    () => ({}),
    (node) => createSwap(node),
  )
  return (
    <span
      data-glass-swap=""
      {...props}
      ref={(node) => {
        element = node
        if (typeof props.ref === 'function') props.ref(node)
      }}
    />
  )
}

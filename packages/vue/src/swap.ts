import { createSwap } from '@skylence-ai/liquidglass'
import { defineComponent, h, shallowRef } from 'vue'

import { useMade } from './made.ts'
import type { PropsOf } from './props.ts'

/**
 * A label of your own that changes inside glass, as Liquid Glass UI's GlassSwap: when what it holds becomes something
 * else, plain text comes in letter by letter, each letter out of a blur and the dark, and anything else (an icon)
 * rises in as one piece out of a soft blur. Nothing plays for what was there from the start, nor under reduced
 * motion, and a screen reader has the new text at once and whole. GlassButton and GlassButtonGroupItem do this by
 * themselves. A `<span>`: attributes and listeners go to it, the label is the default slot.
 */
export const GlassSwap = defineComponent({
  name: 'GlassSwap',
  setup(_props, { slots }) {
    const element = shallowRef<HTMLSpanElement | null>(null)
    useMade(
      element,
      () => ({}),
      (node) => createSwap(node),
    )
    return () => h('span', { ref: element, 'data-glass-swap': '' }, slots['default']?.())
  },
})

export type GlassSwapProps = PropsOf<typeof GlassSwap>

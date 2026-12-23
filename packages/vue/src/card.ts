import { defineComponent, h, ref } from 'vue'

import { cardProps, type PropsOf } from './props.ts'
import { useGlass } from './use-glass.ts'

const clamp = (v: number): number => Math.min(1, Math.max(0, v))

/**
 * A card made of glass, after Liquid Glass UI's GlassCard: a `<div>` your content sits on. Its
 * face frosts and tints whatever lies behind it (a `backdrop`), so the text stays readable, and
 * its rim pulls it towards the centre; tinted glass (`material="tinted"`) is the card's own
 * background colour, with no backdrop. It stays still under the pointer, as a card holds content:
 * a press only lights it where it lands. Its look before the glass draws, and where it cannot,
 * comes from `glass.css` (`data-glass-card`): 28 px corners unless yours, a tint and a frost in
 * CSS, and a soft drop shadow it keeps on every tier. Size and padding are yours. The content is
 * the default slot.
 */
export const GlassCard = defineComponent({
  name: 'GlassCard',
  props: cardProps,
  setup(props, { slots }) {
    const element = ref<HTMLDivElement | null>(null)
    useGlass(element, () => ({
      material: props.material,
      tint: props.tint,
      blur: props.blur,
      live: props.live,
      backdrop: props.backdrop,
      tier: props.tier,
      kind: 'card',
      // Read on demand: optics written in place are a new object on every render, and useGlass hangs the glass on their content.
      get optics() {
        return props.optics
      },
    }))
    return () => {
      // The same tint and frost in CSS, until the glass draws.
      const look: Record<`--${string}`, string> = {}
      if (props.tint !== undefined) {
        look['--glass-card-tint'] = `${clamp(props.tint) * 100}%`
        look['--glass-card-tint-dark'] = look['--glass-card-tint']
      }
      if (props.blur !== undefined) look['--glass-card-blur'] = `${Math.max(0, props.blur)}px`
      return h(
        'div',
        {
          ref: element,
          'data-glass': '',
          'data-glass-card': '',
          'data-glass-material': props.material === 'tinted' ? 'tinted' : undefined,
          // No style attribute at all while there is nothing to put in it, as React's has none.
          ...(Object.keys(look).length === 0 ? {} : { style: look }),
        },
        slots['default']?.(),
      )
    }
  },
})

export type GlassCardProps = PropsOf<typeof GlassCard>

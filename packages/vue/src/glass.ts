import { defineComponent, h, ref } from 'vue'

import { glassProps, type PropsOf } from './props.ts'
import { useGlass } from './use-glass.ts'

/**
 * A div of glass. The material comes from `@skylence-ai/liquidglass/glass.css` (import it once); this
 * adds refraction where the browser draws it. That happens after mounting, so the server and the
 * client render the same markup: `data-glass` only, never a tier. Attributes, classes, styles and
 * listeners go to the div; the default slot is its content.
 */
export const Glass = defineComponent({
  name: 'Glass',
  props: glassProps,
  setup(props, { slots }) {
    const element = ref<HTMLDivElement | null>(null)
    useGlass(element, () => props)
    return () =>
      h(
        'div',
        {
          ref: element,
          'data-glass': '',
          'data-glass-material': props.material === 'tinted' ? 'tinted' : undefined,
        },
        slots['default']?.(),
      )
  },
})

export type GlassProps = PropsOf<typeof Glass>

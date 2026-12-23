import { defineComponent, h, ref } from 'vue'

import { buttonProps, type PropsOf } from './props.ts'
import { useGlass } from './use-glass.ts'

/**
 * A button made of glass, after Liquid Glass UI's GlassButton: a real `<button>` (type `button`
 * unless you say otherwise) that is the glass itself, so focus, the keyboard, `disabled` and forms
 * are the browser's own. It answers the pointer and the keys (`interactive`, default true) once it
 * draws on the webgl2 tier: clear glass from a `backdrop`, tinted glass (`material="tinted"`, in
 * the button's own background colour: give it one with a class or a style) with none. Held and
 * dragged, it follows the pointer a little way, stretches along the pull and swings back when let
 * go (`pull`, default true, as theirs; a press that does not move clicks as ever). Its look before
 * that, and where that cannot draw, comes from `glass.css` (`data-glass-button`), as do its sizes;
 * your own classes override both. The label is the default slot, the icon the `icon` slot.
 */
export const GlassButton = defineComponent({
  name: 'GlassButton',
  props: buttonProps,
  setup(props, { slots }) {
    const element = ref<HTMLButtonElement | null>(null)
    useGlass(element, () => props)
    return () => {
      // The slots' nodes go straight into the button's children, with no fragment or placeholder around them,
      // so the DOM is the one React's GlassButton makes.
      const icon = slots['icon']?.() ?? []
      return h(
        'button',
        {
          ref: element,
          'data-glass': '',
          'data-glass-button': '',
          'data-glass-size': props.size,
          'data-glass-material': props.material === 'tinted' ? 'tinted' : undefined,
          'data-glass-tempo': props.tempo,
          type: 'button',
        },
        [
          ...(props.iconPosition === 'start' ? icon : []),
          ...(slots['default']?.() ?? []),
          ...(props.iconPosition === 'end' ? icon : []),
        ],
      )
    }
  },
})

export type GlassButtonProps = PropsOf<typeof GlassButton>

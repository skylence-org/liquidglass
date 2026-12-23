import { createInput, type InputSize } from '@skylence-ai/liquidglass'
import { defineComponent, h, mergeProps, shallowRef } from 'vue'

import { split, useControlled } from './field.ts'
import { useMade } from './made.ts'
import { cardProps, carries, optional, sourceBackdrop, withDefault, type PropsOf } from './props.ts'
import { sourceOf } from './use-glass.ts'

const cross = (): ReturnType<typeof h> =>
  h(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.25',
      'stroke-linecap': 'round',
      'aria-hidden': 'true',
    },
    [h('path', { d: 'M7 7l10 10M17 7 7 17' })],
  )

/**
 * A text field made of glass, after Liquid Glass UI's GlassInput: a real `<input>` in a pill of
 * glass, so typing, focus, forms (`name`, `type`, `required`), autofill and the accessibility tree
 * are the browser's. Use it controlled (`value` with `valueChange`, or `v-model:value`) or not
 * (`defaultValue`). The glass frosts and bends what lies behind it (a `backdrop`) and leans its
 * light to the pointer; a failed check shakes it. Its look before the glass draws, and where it
 * cannot, comes from `glass.css` (`data-glass-input`). The `start` and `end` slots are what
 * stands before and after the text (an icon, `https://`): pressing them focuses the field.
 * `class` (its width, 18rem by default) and `style` go to the field, every other attribute and
 * listener to the input, which a ref to the component has as `input`.
 */
export const GlassInput = defineComponent({
  name: 'GlassInput',
  inheritAttrs: false,
  props: {
    /** The text, for a field its owner keeps (`v-model:value`, or with `valueChange`). */
    value: optional<string | number>([String, Number]),
    /** The text it starts with, for a field of its own. */
    defaultValue: optional<string | number>([String, Number]),
    /** 32, 40 or 48 px tall: `sm`, `md` (the default) or `lg`. */
    size: withDefault<InputSize>(String, 'md'),
    /** A button that empties the field while it has text. Default true. */
    clearable: withDefault<boolean>(Boolean, true),
    /** The clear button's accessible name. Default `Clear`: say it in your page's language. */
    clearLabel: withDefault<string>(String, 'Clear'),
    /** Shake from side to side when the value fails its check (a submit, or `aria-invalid` coming on). Default true. */
    shake: optional<boolean>(Boolean),
    /** How much tint covers the backdrop (0 to 1). Default 0.74. */
    tint: cardProps.tint,
    /** How much the backdrop is frosted, in px like CSS `blur()`. Default 3.5. */
    blur: cardProps.blur,
    /** Upload and redraw the backdrop on every frame, for a canvas that changes behind the field. Default false. */
    live: cardProps.live,
    /** Fine-tuning of the glass, merged over the field's own. */
    optics: cardProps.optics,
    /** The image or canvas under the field, or a ref to it: the glass draws itself from it (the webgl2 tier). */
    backdrop: sourceBackdrop,
    /** The highest tier to use. */
    tier: cardProps.tier,
    /** The input's own class. */
    inputClass: optional<string | Record<string, unknown> | unknown[]>([String, Object, Array]),
  },
  emits: { 'update:value': carries<string>(), valueChange: carries<string>() },
  setup(props, { attrs, emit, expose, slots }) {
    const host = shallowRef<HTMLDivElement | null>(null)
    const input = shallowRef<HTMLInputElement | null>(null)
    useMade(
      host,
      () => ({
        size: props.size,
        backdrop: sourceOf(props.backdrop),
        live: props.live,
        tier: props.tier,
        tint: props.tint,
        blur: props.blur,
        shake: props.shake,
        optics: props.optics,
      }),
      createInput,
    )
    const settle = useControlled(input, () => props.value)
    const changed = (): void => {
      const value = input.value?.value ?? ''
      emit('update:value', value)
      emit('valueChange', value)
      void settle()
    }
    // An owner's value is written into the input from here on (useControlled), and the attribute with it.
    const first = props.value
    const beside = (name: 'start' | 'end'): ReturnType<typeof h>[] => {
      const content = slots[name]?.()
      return content === undefined ? [] : [h('span', { [`data-glass-${name}`]: '' }, content)]
    }
    expose({ input })
    return () => {
      const { outside, inside } = split(attrs)
      // The clear button is out from the first paint when there is text to start with.
      const filled = String(props.value ?? props.defaultValue ?? '') !== ''
      return h(
        'div',
        {
          'data-glass-input': '',
          'data-glass-size': props.size,
          'data-filled': props.clearable && filled ? '' : undefined,
          ...outside,
          ref: host,
        },
        [
          ...beside('start'),
          h(
            'input',
            mergeProps({ type: 'text' }, inside, {
              ...(props.inputClass === undefined ? {} : { class: props.inputClass }),
              '^value': props.value === undefined ? props.defaultValue : first,
              onInput: changed,
              ref: input,
            }),
          ),
          ...beside('end'),
          ...(props.clearable
            ? [
                h(
                  'button',
                  {
                    type: 'button',
                    'data-glass-clear': '',
                    'data-glass-drop': '',
                    'aria-label': props.clearLabel,
                    'aria-hidden': filled ? undefined : 'true',
                    tabindex: filled ? undefined : -1,
                  },
                  [cross()],
                ),
              ]
            : []),
        ],
      )
    }
  },
})

export type GlassInputProps = PropsOf<typeof GlassInput>

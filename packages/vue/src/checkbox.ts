import {
  createCheckbox,
  type CheckboxShape,
  type CheckboxSize,
  type GlassCheckboxOptions,
} from '@skylence-ai/liquidglass'
import { defineComponent, h, mergeProps, shallowRef } from 'vue'

import { split, useControlled } from './field.ts'
import { useMade } from './made.ts'
import { carries, optional, withDefault, type PropsOf } from './props.ts'

/**
 * A checkbox made of glass, after Liquid Glass UI's Checkbox: a real `<input type="checkbox">`
 * covering its box, so focus, Space, labels (`id` and a `<label for>`, or a label around it),
 * forms (`name`, `value`) and the accessibility tree are the browser's. Use it controlled
 * (`checked` with `checkedChange`, or `v-model:checked`) or not (`defaultChecked`). The box is
 * drawn by the glass once it can (WebGL2); before that, and where it cannot, by `glass.css`
 * (`data-glass-checkbox`). `class` and `style` go to the box, every other attribute and listener
 * to the input, which a ref to the component has as `input`.
 */
export const GlassCheckbox = defineComponent({
  name: 'GlassCheckbox',
  inheritAttrs: false,
  props: {
    /** Whether it is on, for one its owner keeps (`v-model:checked`, or with `checkedChange`). */
    checked: optional<boolean>(Boolean),
    /** Whether it starts on, for one of its own. */
    defaultChecked: optional<boolean>(Boolean),
    /** The box's side: `sm` 18, `md` 22 (the default) or `lg` 28 px. */
    size: withDefault<CheckboxSize>(String, 'md'),
    /** `rounded` (the default) or `circle`. */
    shape: withDefault<CheckboxShape>(String, 'rounded'),
    /** The box's colour while checked: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
    color: optional<string>(String),
    /** How much the cap swells under a press, as a share of its size at rest. Default 1.18. */
    swell: optional<GlassCheckboxOptions['swell']>(Number),
    /** How fast the press arrives, in rad/s (a larger number is quicker), as on the slider. Default 16. */
    pressSpeed: optional<GlassCheckboxOptions['pressSpeed']>(Number),
    /** How much the press overshoots before it settles, 0 (none) to 1, as on the slider. Default 0.4. */
    pressBounce: optional<GlassCheckboxOptions['pressBounce']>(Number),
    /** The highest tier to use. */
    tier: optional<GlassCheckboxOptions['tier']>(String),
  },
  emits: { 'update:checked': carries<boolean>(), checkedChange: carries<boolean>() },
  setup(props, { attrs, emit, expose }) {
    const box = shallowRef<HTMLSpanElement | null>(null)
    const input = shallowRef<HTMLInputElement | null>(null)
    useMade(
      box,
      () => ({
        size: props.size,
        shape: props.shape,
        color: props.color,
        swell: props.swell,
        pressSpeed: props.pressSpeed,
        pressBounce: props.pressBounce,
        tier: props.tier,
      }),
      createCheckbox,
    )
    const settle = useControlled(input, () => props.checked)
    const changed = (): void => {
      const checked = input.value?.checked === true
      emit('update:checked', checked)
      emit('checkedChange', checked)
      void settle()
    }
    // An owner's value is written into the input from here on; the attribute stays the first one, as React's does.
    const first = props.checked
    expose({ input })
    return () => {
      // The css tier draws the box in the colour the glass does, from the first paint.
      const { outside, inside } = split(attrs, { '--glass-checkbox-color': props.color })
      return h(
        'span',
        {
          'data-glass-checkbox': '',
          'data-glass-size': props.size,
          'data-glass-shape': props.shape,
          ...outside,
          ref: box,
        },
        [
          h(
            'input',
            mergeProps({ type: 'checkbox' }, inside, {
              '^checked': (first ?? props.defaultChecked) === true ? '' : undefined,
              onChange: changed,
              ref: input,
            }),
          ),
        ],
      )
    }
  },
})

export type GlassCheckboxProps = PropsOf<typeof GlassCheckbox>

import { createSwitch, type GlassSwitchOptions, type SwitchSize } from '@skylence-ai/liquidglass'
import { defineComponent, h, mergeProps, shallowRef } from 'vue'

import { split, useControlled } from './field.ts'
import { useMade } from './made.ts'
import { carries, optional, withDefault, type PropsOf } from './props.ts'

/**
 * A switch made of glass, after Liquid Glass UI's Switch: a real `<input type="checkbox"
 * role="switch">` inside its track, so focus, Space, labels (`id` and a `<label for>`, or a label
 * around it), forms (`name`, `value`) and the accessibility tree are the browser's. Use it
 * controlled (`checked` with `checkedChange`, or `v-model:checked`) or not (`defaultChecked`).
 * The track is drawn by the glass once it can (WebGL2); before that, and where it cannot, by
 * `glass.css` (`data-glass-switch`). `class` and `style` go to the track, every other attribute
 * and listener to the input, which a ref to the component has as `input`.
 */
export const GlassSwitch = defineComponent({
  name: 'GlassSwitch',
  inheritAttrs: false,
  props: {
    /** Whether it is on, for one its owner keeps (`v-model:checked`, or with `checkedChange`). */
    checked: optional<boolean>(Boolean),
    /** Whether it starts on, for one of its own. */
    defaultChecked: optional<boolean>(Boolean),
    /** The track's height: `sm` 22, `md` 28 (the default) or `lg` 36 px. */
    size: withDefault<SwitchSize>(String, 'md'),
    /** The track's colour while on: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
    color: optional<string>(String),
    /** The pressed lens's size, as a share of the resting knob's. Default 1.55. */
    lensScale: optional<GlassSwitchOptions['lensScale']>(Number),
    /** How far the pressed lens's edge reads into it, in units of 1/60 of the track's height. Default 26. */
    refraction: optional<GlassSwitchOptions['refraction']>(Number),
    /** How much the knob bounces when it lands, 0 (none) to 0.9. Default 0.3. */
    knobBounce: optional<GlassSwitchOptions['knobBounce']>(Number),
    /** How fast the press arrives, in rad/s (a larger number is quicker), as on the slider. Default 16. */
    pressSpeed: optional<GlassSwitchOptions['pressSpeed']>(Number),
    /** How much the press overshoots before it settles, 0 (none) to 1, as on the slider. Default 0.4. */
    pressBounce: optional<GlassSwitchOptions['pressBounce']>(Number),
    /** The highest tier to use. */
    tier: optional<GlassSwitchOptions['tier']>(String),
  },
  emits: { 'update:checked': carries<boolean>(), checkedChange: carries<boolean>() },
  setup(props, { attrs, emit, expose }) {
    const track = shallowRef<HTMLSpanElement | null>(null)
    const input = shallowRef<HTMLInputElement | null>(null)
    useMade(
      track,
      () => ({
        size: props.size,
        color: props.color,
        lensScale: props.lensScale,
        refraction: props.refraction,
        knobBounce: props.knobBounce,
        pressSpeed: props.pressSpeed,
        pressBounce: props.pressBounce,
        tier: props.tier,
      }),
      createSwitch,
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
      // The css tier draws the track in the colour the glass does, from the first paint.
      const { outside, inside } = split(attrs, { '--glass-switch-color': props.color })
      return h('span', { 'data-glass-switch': '', 'data-glass-size': props.size, ...outside, ref: track }, [
        h(
          'input',
          mergeProps({ type: 'checkbox', role: 'switch' }, inside, {
            '^checked': (first ?? props.defaultChecked) === true ? '' : undefined,
            onChange: changed,
            ref: input,
          }),
        ),
      ])
    }
  },
})

export type GlassSwitchProps = PropsOf<typeof GlassSwitch>

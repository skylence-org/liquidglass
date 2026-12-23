import { createCounter, createSlider, type GlassSliderOptions, type SliderSize } from '@skylence-ai/liquidglass'
import { defineComponent, h, mergeProps, onUpdated, shallowRef, useId, type ShallowRef } from 'vue'

import { split, useControlled } from './field.ts'
import { useMade } from './made.ts'
import { carries, optional, withDefault, type PropsOf } from './props.ts'

/** The value on its drums, following the input: its own moves, and a new `value` on each render. Returns what shows the input's value now. */
function useCounter(
  counter: Readonly<ShallowRef<HTMLSpanElement | null>>,
  input: Readonly<ShallowRef<HTMLInputElement | null>>,
): () => void {
  const drums = useMade(
    counter,
    () => ({ follow: true }),
    (node, options) => createCounter(node, options),
  )
  const show = (): void => {
    if (input.value !== null) drums.value?.set(input.value.value, input.value.valueAsNumber)
  }
  onUpdated(show)
  return show
}

/**
 * A slider made of glass, after Liquid Glass UI's RangeSlider: a real `<input type="range">`
 * inside its track, so focus, the keys, labels, forms (`name`), `min`, `max`, `step` and the
 * accessibility tree are the browser's. Use it controlled (`value` with `valueChange`, or
 * `v-model:value`) or not (`defaultValue`). With a `label` (a prop, or a slot) or `showValue`,
 * their row above the track: the label, and the value on rolling drums. The track is drawn by the
 * glass once it can (WebGL2); before that, and where it cannot, by `glass.css`
 * (`data-glass-slider`). `class` and `style` go to the slider, every other attribute and
 * listener to the input, which a ref to the component has as `input`.
 */
export const GlassSlider = defineComponent({
  name: 'GlassSlider',
  inheritAttrs: false,
  props: {
    /** The value, for one its owner keeps (`v-model:value`, or with `valueChange`). */
    value: optional<number>(Number),
    /** The value it starts at, for one of its own. */
    defaultValue: optional<number>(Number),
    /** A label above the track, for the input: this text, or the `label` slot. */
    label: optional<string>(String),
    /** Shows the value above the track, its digits rolling to each new one (their GlassCounter). */
    showValue: Boolean,
    /** The track's height: `sm` 8, `md` 12 (the default), `lg` 18 or `xl` 26 px. */
    size: withDefault<SliderSize>(String, 'md'),
    /** The filled part of the track: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
    color: optional<string>(String),
    /** At rest: 1 (the default) a flat white pill, 0 clear glass. Held, it is always clear glass. */
    restFrost: optional<GlassSliderOptions['restFrost']>(Number),
    /** The held lens's size: 1 (the default) is the full lens, down to 0.57, no taller than the thumb at rest. Its optics shrink with it. */
    lensScale: optional<GlassSliderOptions['lensScale']>(Number),
    /** How far the held lens's edge reads into it, in units of 1/32 of the track's height. Default 37. */
    refraction: optional<GlassSliderOptions['refraction']>(Number),
    /** How fast the press arrives, in rad/s (a larger number is quicker). Default 16. */
    pressSpeed: optional<GlassSliderOptions['pressSpeed']>(Number),
    /** How much the press overshoots before it settles, 0 (none) to 1. Default 0.4. */
    pressBounce: optional<GlassSliderOptions['pressBounce']>(Number),
    /** The highest tier to use. */
    tier: optional<GlassSliderOptions['tier']>(String),
  },
  emits: { 'update:value': carries<number>(), valueChange: carries<number>() },
  setup(props, { attrs, emit, expose, slots }) {
    const track = shallowRef<HTMLSpanElement | null>(null)
    const input = shallowRef<HTMLInputElement | null>(null)
    const counter = shallowRef<HTMLSpanElement | null>(null)
    const own = useId()
    useMade(
      track,
      () => ({
        size: props.size,
        color: props.color,
        restFrost: props.restFrost,
        lensScale: props.lensScale,
        refraction: props.refraction,
        pressSpeed: props.pressSpeed,
        pressBounce: props.pressBounce,
        tier: props.tier,
      }),
      createSlider,
    )
    const settle = useControlled(input, () => props.value)
    // After useControlled: the drums show what the owner says, not a move it refused.
    const show = useCounter(counter, input)
    const changed = async (): Promise<void> => {
      show()
      const value = input.value?.valueAsNumber ?? 0
      emit('update:value', value)
      emit('valueChange', value)
      await settle()
      show()
    }
    // The number as text, there before any script. The drums take its place, and Vue never writes there again (it would wipe them).
    const first = props.value ?? props.defaultValue
    const text = first === undefined ? '' : String(first)
    const head = (id: unknown): ReturnType<typeof h>[] => {
      const label = slots['label']?.() ?? props.label
      if (label === undefined && !props.showValue) return []
      return [
        h('div', { 'data-glass-slider-head': '' }, [
          ...(label === undefined ? [] : [h('label', { for: id }, label)]),
          ...(props.showValue
            ? [h('span', { 'data-glass-slider-value': '', 'aria-hidden': 'true', ref: counter, textContent: text })]
            : []),
        ]),
      ]
    }
    expose({ input })
    return () => {
      const { outside, inside } = split(attrs)
      const id = inside['id'] ?? own
      const start = props.value === undefined ? props.defaultValue : first
      return h('div', { 'data-glass-slider-field': '', ...outside }, [
        ...head(id),
        h(
          'span',
          {
            'data-glass-slider': '',
            'data-glass-size': props.size,
            // The css tier fills the track in the colour the glass does, from the first paint.
            ...(props.color === undefined ? {} : { style: { '--glass-slider-color': props.color } }),
            ref: track,
          },
          [
            h(
              'input',
              mergeProps({ type: 'range' }, inside, {
                id,
                '^value': start,
                onInput: changed,
                ref: input,
              }),
            ),
          ],
        ),
      ])
    }
  },
})

export type GlassSliderProps = PropsOf<typeof GlassSlider>

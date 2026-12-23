import { createCounter, createSlider, type GlassSliderOptions, type SliderSize } from '@skylence-ai/liquidglass'
import {
  children,
  createEffect,
  createSignal,
  createUniqueId,
  mergeProps,
  on,
  Show,
  splitProps,
  untrack,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { give, hear, keep, outside, outsideKeys } from './field.ts'
import { useMade } from './made.ts'

export type GlassSliderProps = Omit<ComponentProps<'input'>, 'type' | 'size' | 'color' | 'value' | 'children'> & {
  /** The value, for one its owner keeps (with `onValueChange`). */
  value?: number | undefined
  /** The value it starts at, for one of its own. */
  defaultValue?: number | undefined
  /** Called with the new value when the user moves it (after `onInput`). */
  onValueChange?: ((value: number) => void) | undefined
  /** A label above the track, for the input. */
  label?: JSX.Element
  /** Shows the value above the track, its digits rolling to each new one (their GlassCounter). */
  showValue?: boolean | undefined
  /** The track's height: `sm` 8, `md` 12 (the default), `lg` 18 or `xl` 26 px. */
  size?: SliderSize | undefined
  /** The filled part of the track: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
} & Omit<GlassSliderOptions, 'size' | 'color'>

const sliderKeys = [
  'size',
  'color',
  'restFrost',
  'lensScale',
  'refraction',
  'pressSpeed',
  'pressBounce',
  'tier',
] as const

/**
 * A slider made of glass, after Liquid Glass UI's RangeSlider: a real `<input type="range">`
 * inside its track, so focus, the keys, labels, forms (`name`), `min`, `max`, `step` and the
 * accessibility tree are the browser's. Use it controlled (`value` with `onValueChange`) or not
 * (`defaultValue`). With `label` or `showValue`, their row above the track: the label, and the
 * value on rolling drums. The track is drawn by the glass once it can (WebGL2); before that, and
 * where it cannot, by `glass.css` (`data-glass-slider`). `class`, `classList` and `style` go to
 * the slider, everything else to the input, `ref` included.
 */
export function GlassSlider(props: GlassSliderProps): JSX.Element {
  const [options, look, local, rest] = splitProps(mergeProps({ size: 'md' } as const, props), sliderKeys, outsideKeys, [
    'value',
    'defaultValue',
    'label',
    'showValue',
    'onInput',
    'onValueChange',
    'id',
    'ref',
  ])
  let track: HTMLSpanElement | undefined
  let input: HTMLInputElement | undefined
  const [counter, setCounter] = createSignal<HTMLSpanElement>()
  const own = `glass-slider-${createUniqueId()}`
  const id = (): string => local.id ?? own
  useMade(
    () => track,
    () => ({ ...options }),
    createSlider,
  )
  const drums = useMade(
    () => (local.showValue === true ? counter() : undefined),
    () => ({ follow: true }),
    createCounter,
  )
  const settle = keep(
    () => input,
    () => local.value,
  )
  /** The owner's value in the input, and what the input shows then on the drums. */
  const show = (): void => {
    settle()
    if (input !== undefined) untrack(drums)?.set(input.value, input.valueAsNumber)
  }
  // Another range moves the value too.
  createEffect(on(() => [local.value, rest.min, rest.max, rest.step, drums()], show))
  const changed = (event: InputEvent & { currentTarget: HTMLInputElement; target: HTMLInputElement }): void => {
    const value = event.currentTarget.valueAsNumber
    hear(local.onInput, event)
    local.onValueChange?.(value)
    show()
  }
  // The attribute is what it starts at, and what a form reset goes back to.
  const first = untrack(() => local.value ?? local.defaultValue)
  const start = first === undefined ? {} : { 'attr:value': String(first) }
  const label = children(() => local.label)
  return (
    <div data-glass-slider-field="" {...outside(look)}>
      <Show when={label() !== undefined || local.showValue === true}>
        <div data-glass-slider-head="">
          <Show when={label() !== undefined}>
            <label for={id()}>{label()}</label>
          </Show>
          <Show when={local.showValue === true}>
            <span
              data-glass-slider-value=""
              aria-hidden="true"
              ref={(node) => {
                setCounter(node)
              }}
            >
              {/* The number as text, there before any script. The drums take its place, and Solid never writes there again. */}
              {untrack(() => String(local.value ?? local.defaultValue ?? ''))}
            </span>
          </Show>
        </div>
      </Show>
      <span
        data-glass-slider=""
        data-glass-size={options.size}
        // The css tier fills the track in the colour the glass does, from the first paint.
        {...outside({}, { '--glass-slider-color': options.color })}
        ref={(node) => {
          track = node
        }}
      >
        <input
          type="range"
          {...rest}
          {...start}
          id={id()}
          onInput={changed}
          ref={(node) => {
            input = node
            give(local.ref, node)
          }}
        />
      </span>
    </div>
  )
}

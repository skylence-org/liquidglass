import { createCounter, createSlider, type GlassSliderOptions, type SliderSize } from '@skylence-ai/liquidglass'
import {
  useEffect,
  useId,
  useRef,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'

import { useRefs } from './use-glass.ts'

export type GlassSliderProps = Omit<
  ComponentPropsWithoutRef<'input'>,
  'type' | 'size' | 'color' | 'value' | 'defaultValue'
> & {
  /** The input's ref. */
  ref?: Ref<HTMLInputElement> | undefined
  /** The value, controlled (with `onChange` or `onValueChange`). */
  value?: number | undefined
  /** The value it starts at, uncontrolled. */
  defaultValue?: number | undefined
  /** Called with the new value when the user moves it (after `onChange`). */
  onValueChange?: ((value: number) => void) | undefined
  /** A label above the track, for the input. */
  label?: ReactNode
  /** Shows the value above the track, its digits rolling to each new one (their GlassCounter). */
  showValue?: boolean | undefined
  /** The track's height: `sm` 8, `md` 12 (the default), `lg` 18 or `xl` 26 px. */
  size?: SliderSize | undefined
  /** The filled part of the track: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
  /** The slider's class (the label, the value and the track in a column). */
  className?: string | undefined
  /** The slider's style. */
  style?: CSSProperties | undefined
} & Omit<GlassSliderOptions, 'size' | 'color'>

/** The glass of the track, made again when one of its options changes. */
function useSlider(track: RefObject<HTMLSpanElement | null>, options: GlassSliderOptions): void {
  const { size, color, restFrost, lensScale, refraction, pressSpeed, pressBounce, tier } = options
  useEffect(() => {
    const node = track.current
    const made =
      node === null
        ? null
        : createSlider(node, {
            ...(size === undefined ? {} : { size }),
            ...(color === undefined ? {} : { color }),
            ...(restFrost === undefined ? {} : { restFrost }),
            ...(lensScale === undefined ? {} : { lensScale }),
            ...(refraction === undefined ? {} : { refraction }),
            ...(pressSpeed === undefined ? {} : { pressSpeed }),
            ...(pressBounce === undefined ? {} : { pressBounce }),
            ...(tier === undefined ? {} : { tier }),
          })
    return () => {
      made?.destroy()
    }
  }, [track, size, color, restFrost, lensScale, refraction, pressSpeed, pressBounce, tier])
}

/** The value on its drums, following the input: its own moves, and a new `value` on each render. */
function useCounter(
  counter: RefObject<HTMLSpanElement | null>,
  input: RefObject<HTMLInputElement | null>,
  on: boolean,
): void {
  const shown = useRef<(() => void) | null>(null)
  useEffect(() => {
    const node = counter.current
    const field = input.current
    const drums = on && node !== null && field !== null ? createCounter(node, { follow: true }) : null
    const update = (): void => {
      if (field !== null) drums?.set(field.value, field.valueAsNumber)
    }
    shown.current = drums === null ? null : update
    field?.addEventListener('input', update)
    return () => {
      field?.removeEventListener('input', update)
      shown.current = null
      drums?.destroy()
    }
  }, [counter, input, on])
  useEffect(() => {
    shown.current?.()
  })
}

/** The css tier fills the track in the colour the glass does, from the first paint. */
const tint = (color: string | undefined): CSSProperties | undefined =>
  color === undefined ? undefined : Object.fromEntries([['--glass-slider-color', color]])

/** Their row above the track: the label, and the value on its drums. */
function Head({
  label,
  inputId,
  showValue,
  first,
  counter,
}: {
  label: ReactNode
  inputId: string
  showValue: boolean
  first: number | undefined
  counter: RefObject<HTMLSpanElement | null>
}): ReactElement {
  // What React puts in the value, once: the number as text, there before any script. The drums
  // take its place, and React never writes there again (it would wipe them).
  const initial = useRef(first === undefined ? '' : String(first)).current
  return (
    <div data-glass-slider-head="">
      {label !== undefined && <label htmlFor={inputId}>{label}</label>}
      {showValue && (
        <span data-glass-slider-value="" aria-hidden="true" ref={counter} suppressHydrationWarning>
          {initial}
        </span>
      )}
    </div>
  )
}

/**
 * A slider made of glass, after Liquid Glass UI's RangeSlider: a real `<input type="range">`
 * inside its track, so focus, the keys, labels, forms (`name`), `min`, `max`, `step` and the
 * accessibility tree are the browser's. Use it controlled (`value` with `onChange` or
 * `onValueChange`) or not (`defaultValue`). With `label` or `showValue`, their row above the
 * track: the label, and the value on rolling drums. The track is drawn by the glass once it can
 * (WebGL2); before that, and where it cannot, by `glass.css` (`data-glass-slider`). Props other
 * than those below go to the input.
 */
export function GlassSlider({
  size = 'md',
  color,
  restFrost,
  lensScale,
  refraction,
  pressSpeed,
  pressBounce,
  tier,
  label,
  showValue = false,
  className,
  style,
  value,
  defaultValue,
  onChange,
  onValueChange,
  id,
  ref,
  ...props
}: GlassSliderProps): ReactElement {
  const track = useRef<HTMLSpanElement | null>(null)
  const input = useRef<HTMLInputElement | null>(null)
  const counter = useRef<HTMLSpanElement | null>(null)
  const own = useId()
  useSlider(track, { size, color, restFrost, lensScale, refraction, pressSpeed, pressBounce, tier })
  useCounter(counter, input, showValue)
  const changed = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange?.(event)
    onValueChange?.(event.currentTarget.valueAsNumber)
  }
  return (
    <div data-glass-slider-field="" className={className} style={style}>
      {(label !== undefined || showValue) && (
        <Head label={label} inputId={id ?? own} showValue={showValue} first={value ?? defaultValue} counter={counter} />
      )}
      <span data-glass-slider="" data-glass-size={size} style={tint(color)} ref={track}>
        <input
          type="range"
          {...props}
          id={id ?? own}
          {...(value === undefined ? {} : { value })}
          {...(defaultValue === undefined ? {} : { defaultValue })}
          onChange={changed}
          ref={useRefs(input, ref)}
        />
      </span>
    </div>
  )
}

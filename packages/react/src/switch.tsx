import { createSwitch, type GlassSwitchOptions, type SwitchSize } from '@skylence-ai/liquidglass'
import {
  useEffect,
  useRef,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactElement,
  type Ref,
} from 'react'

import { useRefs } from './use-glass.ts'

export type GlassSwitchProps = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'size' | 'color'> & {
  /** The input's ref. */
  ref?: Ref<HTMLInputElement> | undefined
  /** The track's height: `sm` 22, `md` 28 (the default) or `lg` 36 px. */
  size?: SwitchSize | undefined
  /** The track's colour while on: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
  /** Called with the new state when the switch is toggled (after `onChange`). */
  onCheckedChange?: ((checked: boolean) => void) | undefined
  /** The track's class (the input inside it is unseen). */
  className?: string | undefined
  /** The track's style. */
  style?: CSSProperties | undefined
} & Omit<GlassSwitchOptions, 'size' | 'color'>

/**
 * A switch made of glass, after Liquid Glass UI's Switch: a real `<input type="checkbox"
 * role="switch">` inside its track, so focus, Space, labels (`id` and a `<label htmlFor>`, or
 * a label around it), forms (`name`, `value`) and the accessibility tree are the browser's. Use
 * it controlled (`checked` with `onChange` or `onCheckedChange`) or not (`defaultChecked`).
 * The track is drawn by the glass once it can (WebGL2); before that, and where it cannot, by
 * `glass.css` (`data-glass-switch`). Props other than those below go to the input.
 */
export function GlassSwitch({
  size = 'md',
  color,
  lensScale,
  refraction,
  knobBounce,
  pressSpeed,
  pressBounce,
  tier,
  className,
  style,
  onChange,
  onCheckedChange,
  ref,
  ...props
}: GlassSwitchProps): ReactElement {
  const track = useRef<HTMLSpanElement | null>(null)
  const input = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    const node = track.current
    const made =
      node === null
        ? null
        : createSwitch(node, {
            size,
            ...(color === undefined ? {} : { color }),
            ...(lensScale === undefined ? {} : { lensScale }),
            ...(refraction === undefined ? {} : { refraction }),
            ...(knobBounce === undefined ? {} : { knobBounce }),
            ...(pressSpeed === undefined ? {} : { pressSpeed }),
            ...(pressBounce === undefined ? {} : { pressBounce }),
            ...(tier === undefined ? {} : { tier }),
          })
    return () => {
      made?.destroy()
    }
  }, [size, color, lensScale, refraction, knobBounce, pressSpeed, pressBounce, tier])
  const changed = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange?.(event)
    onCheckedChange?.(event.currentTarget.checked)
  }
  // The css tier draws the track in the colour the glass does, from the first paint.
  const look = color === undefined ? style : { ...style, '--glass-switch-color': color }
  return (
    <span data-glass-switch="" data-glass-size={size} className={className} style={look} ref={track}>
      <input type="checkbox" role="switch" {...props} onChange={changed} ref={useRefs(input, ref)} />
    </span>
  )
}

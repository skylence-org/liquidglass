import {
  createCheckbox,
  type CheckboxShape,
  type CheckboxSize,
  type GlassCheckboxOptions,
} from '@skylence-ai/liquidglass'
import {
  useEffect,
  useRef,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactElement,
  type Ref,
  type RefObject,
} from 'react'

import { useRefs } from './use-glass.ts'

export type GlassCheckboxProps = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'size' | 'color'> & {
  /** The input's ref. */
  ref?: Ref<HTMLInputElement> | undefined
  /** The box's side: `sm` 18, `md` 22 (the default) or `lg` 28 px. */
  size?: CheckboxSize | undefined
  /** `rounded` (the default) or `circle`. */
  shape?: CheckboxShape | undefined
  /** The box's colour while checked: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
  /** Called with the new state when the checkbox is toggled (after `onChange`). */
  onCheckedChange?: ((checked: boolean) => void) | undefined
  /** The box's class (the input inside it is unseen). */
  className?: string | undefined
  /** The box's style. */
  style?: CSSProperties | undefined
} & Omit<GlassCheckboxOptions, 'size' | 'shape' | 'color'>

/** The glass of the box, made again when one of its options changes. */
function useCheckbox(box: RefObject<HTMLSpanElement | null>, options: GlassCheckboxOptions): void {
  const { size, shape, color, swell, pressSpeed, pressBounce, tier } = options
  useEffect(() => {
    const node = box.current
    const made =
      node === null
        ? null
        : createCheckbox(node, {
            ...(size === undefined ? {} : { size }),
            ...(shape === undefined ? {} : { shape }),
            ...(color === undefined ? {} : { color }),
            ...(swell === undefined ? {} : { swell }),
            ...(pressSpeed === undefined ? {} : { pressSpeed }),
            ...(pressBounce === undefined ? {} : { pressBounce }),
            ...(tier === undefined ? {} : { tier }),
          })
    return () => {
      made?.destroy()
    }
  }, [box, size, shape, color, swell, pressSpeed, pressBounce, tier])
}

/**
 * A checkbox made of glass, after Liquid Glass UI's Checkbox: a real `<input type="checkbox">`
 * covering its box, so focus, Space, labels (`id` and a `<label htmlFor>`, or a label around it),
 * forms (`name`, `value`) and the accessibility tree are the browser's. Use it controlled
 * (`checked` with `onChange` or `onCheckedChange`) or not (`defaultChecked`). The box is drawn by
 * the glass once it can (WebGL2); before that, and where it cannot, by `glass.css`
 * (`data-glass-checkbox`). Props other than those below go to the input.
 */
export function GlassCheckbox({
  size = 'md',
  shape = 'rounded',
  color,
  swell,
  pressSpeed,
  pressBounce,
  tier,
  className,
  style,
  onChange,
  onCheckedChange,
  ref,
  ...props
}: GlassCheckboxProps): ReactElement {
  const box = useRef<HTMLSpanElement | null>(null)
  const input = useRef<HTMLInputElement | null>(null)
  useCheckbox(box, { size, shape, color, swell, pressSpeed, pressBounce, tier })
  const changed = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange?.(event)
    onCheckedChange?.(event.currentTarget.checked)
  }
  // The css tier draws the box in the colour the glass does, from the first paint.
  const look = color === undefined ? style : { ...style, '--glass-checkbox-color': color }
  return (
    <span
      data-glass-checkbox=""
      data-glass-size={size}
      data-glass-shape={shape}
      className={className}
      style={look}
      ref={box}
    >
      <input type="checkbox" {...props} onChange={changed} ref={useRefs(input, ref)} />
    </span>
  )
}

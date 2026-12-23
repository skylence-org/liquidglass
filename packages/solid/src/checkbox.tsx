import {
  createCheckbox,
  type CheckboxShape,
  type CheckboxSize,
  type GlassCheckboxOptions,
} from '@skylence-ai/liquidglass'
import { mergeProps, splitProps, untrack, type ComponentProps, type JSX } from 'solid-js'

import { give, hear, keep, outside, outsideKeys } from './field.ts'
import { useMade } from './made.ts'

export type GlassCheckboxProps = Omit<ComponentProps<'input'>, 'type' | 'size' | 'color' | 'checked' | 'children'> & {
  /** Whether it is on, for one its owner keeps (with `onCheckedChange`). */
  checked?: boolean | undefined
  /** Whether it starts on, for one of its own. */
  defaultChecked?: boolean | undefined
  /** Called with the new state when the checkbox is toggled (after `onChange`). */
  onCheckedChange?: ((checked: boolean) => void) | undefined
  /** The box's side: `sm` 18, `md` 22 (the default) or `lg` 28 px. */
  size?: CheckboxSize | undefined
  /** `rounded` (the default) or `circle`. */
  shape?: CheckboxShape | undefined
  /** The box's colour while checked: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
} & Omit<GlassCheckboxOptions, 'size' | 'shape' | 'color'>

const checkboxKeys = ['size', 'shape', 'color', 'swell', 'pressSpeed', 'pressBounce', 'tier'] as const

/**
 * A checkbox made of glass, after Liquid Glass UI's Checkbox: a real `<input type="checkbox">`
 * covering its box, so focus, Space, labels (`id` and a `<label for>`, or a label around it),
 * forms (`name`, `value`) and the accessibility tree are the browser's. Use it controlled
 * (`checked` with `onCheckedChange`) or not (`defaultChecked`). The box is drawn by the glass once
 * it can (WebGL2); before that, and where it cannot, by `glass.css` (`data-glass-checkbox`).
 * `class`, `classList` and `style` go to the box, everything else to the input, `ref` included.
 */
export function GlassCheckbox(props: GlassCheckboxProps): JSX.Element {
  const [options, look, local, rest] = splitProps(
    mergeProps({ size: 'md', shape: 'rounded' } as const, props),
    checkboxKeys,
    outsideKeys,
    ['checked', 'defaultChecked', 'onChange', 'onCheckedChange', 'ref'],
  )
  let box: HTMLSpanElement | undefined
  let input: HTMLInputElement | undefined
  useMade(
    () => box,
    () => ({ ...options }),
    createCheckbox,
  )
  const settle = keep(
    () => input,
    () => local.checked,
  )
  const changed = (event: Event & { currentTarget: HTMLInputElement; target: HTMLInputElement }): void => {
    const { checked } = event.currentTarget
    hear(local.onChange, event)
    local.onCheckedChange?.(checked)
    settle()
  }
  // The attribute is what it starts as, and what a form reset goes back to.
  const start = { 'bool:checked': untrack(() => local.checked ?? local.defaultChecked) === true }
  return (
    <span
      data-glass-checkbox=""
      data-glass-size={options.size}
      data-glass-shape={options.shape}
      // The css tier draws the box in the colour the glass does, from the first paint.
      {...outside(look, { '--glass-checkbox-color': options.color })}
      ref={(node) => {
        box = node
      }}
    >
      <input
        type="checkbox"
        {...rest}
        {...start}
        onChange={changed}
        ref={(node) => {
          input = node
          give(local.ref, node)
        }}
      />
    </span>
  )
}

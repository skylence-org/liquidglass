import { createSwitch, type GlassSwitchOptions, type SwitchSize } from '@skylence-ai/liquidglass'
import { mergeProps, splitProps, untrack, type ComponentProps, type JSX } from 'solid-js'

import { give, hear, keep, outside, outsideKeys } from './field.ts'
import { useMade } from './made.ts'

export type GlassSwitchProps = Omit<ComponentProps<'input'>, 'type' | 'size' | 'color' | 'checked' | 'children'> & {
  /** Whether it is on, for one its owner keeps (with `onCheckedChange`). */
  checked?: boolean | undefined
  /** Whether it starts on, for one of its own. */
  defaultChecked?: boolean | undefined
  /** Called with the new state when the switch is toggled (after `onChange`). */
  onCheckedChange?: ((checked: boolean) => void) | undefined
  /** The track's height: `sm` 22, `md` 28 (the default) or `lg` 36 px. */
  size?: SwitchSize | undefined
  /** The track's colour while on: a hex, rgb() or named colour, not a CSS variable. Default #3291FF. */
  color?: string | undefined
} & Omit<GlassSwitchOptions, 'size' | 'color'>

const switchKeys = [
  'size',
  'color',
  'lensScale',
  'refraction',
  'knobBounce',
  'pressSpeed',
  'pressBounce',
  'tier',
] as const

/**
 * A switch made of glass, after Liquid Glass UI's Switch: a real `<input type="checkbox"
 * role="switch">` inside its track, so focus, Space, labels (`id` and a `<label for>`, or a label
 * around it), forms (`name`, `value`) and the accessibility tree are the browser's. Use it
 * controlled (`checked` with `onCheckedChange`) or not (`defaultChecked`). The track is drawn by
 * the glass once it can (WebGL2); before that, and where it cannot, by `glass.css`
 * (`data-glass-switch`). `class`, `classList` and `style` go to the track, everything else to the
 * input, `ref` included.
 */
export function GlassSwitch(props: GlassSwitchProps): JSX.Element {
  const [options, look, local, rest] = splitProps(mergeProps({ size: 'md' } as const, props), switchKeys, outsideKeys, [
    'checked',
    'defaultChecked',
    'onChange',
    'onCheckedChange',
    'ref',
  ])
  let track: HTMLSpanElement | undefined
  let input: HTMLInputElement | undefined
  useMade(
    () => track,
    () => ({ ...options }),
    createSwitch,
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
      data-glass-switch=""
      data-glass-size={options.size}
      // The css tier draws the track in the colour the glass does, from the first paint.
      {...outside(look, { '--glass-switch-color': options.color })}
      ref={(node) => {
        track = node
      }}
    >
      <input
        type="checkbox"
        role="switch"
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

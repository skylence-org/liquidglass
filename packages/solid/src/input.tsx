import { createInput, type InputSize } from '@skylence-ai/liquidglass'
import { children, mergeProps, Show, splitProps, untrack, type ComponentProps, type JSX } from 'solid-js'

import { give, hear, keep, outside, outsideKeys } from './field.ts'
import { useMade } from './made.ts'
import { sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassInputProps = Omit<ComponentProps<'input'>, 'size' | 'prefix' | 'value' | 'children'> & {
  /** The text, for a field its owner keeps (with `onValueChange`). */
  value?: string | number | undefined
  /** The text it starts with, for a field of its own. */
  defaultValue?: string | number | undefined
  /** Called with the new text when the user edits it (after `onInput`). */
  onValueChange?: ((value: string) => void) | undefined
  /** 32, 40 or 48 px tall: `sm`, `md` (the default) or `lg`. */
  size?: InputSize | undefined
  /** Something before the text: an icon, `https://`. Pressing it focuses the field. */
  start?: JSX.Element
  /** Something after the text: an icon, `.com`. */
  end?: JSX.Element
  /** A button that empties the field while it has text. Default true. */
  clearable?: boolean | undefined
  /** The clear button's accessible name. Default `Clear`: say it in your page's language. */
  clearLabel?: string | undefined
  /** Shake from side to side when the value fails its check (a submit, or `aria-invalid` coming on). Default true. */
  shake?: boolean | undefined
  /** How much tint covers the backdrop (0 to 1). Default 0.74. */
  tint?: number | undefined
  /** How much the backdrop is frosted, in px like CSS `blur()`. Default 3.5. */
  blur?: number | undefined
  /** Upload and redraw the backdrop on every frame, for a canvas that changes behind the field. Default false. */
  live?: boolean | undefined
  /** Fine-tuning of the glass, merged over the field's own. */
  optics?: UseGlassOptions['optics']
  /** The image or canvas under the field, or a function that returns it: the glass draws itself from it (the webgl2 tier). */
  backdrop?: SourceBackdrop
  /** The highest tier to use. */
  tier?: UseGlassOptions['tier']
  /** The input's own class. `class` is the field's: its width (default 18rem) and the like. */
  inputClass?: string | undefined
}

const given = (content: JSX.Element): boolean => content !== undefined && content !== null

/**
 * A text field made of glass, after Liquid Glass UI's GlassInput: a real `<input>` in a pill of
 * glass, so typing, focus, forms (`name`, `type`, `required`), autofill and the accessibility tree
 * are the browser's. Use it controlled (`value` with `onValueChange`) or not (`defaultValue`). The
 * glass frosts and bends what lies behind it (a `backdrop`) and leans its light to the pointer; a
 * failed check shakes it. Its look before the glass draws, and where it cannot, comes from
 * `glass.css` (`data-glass-input`). `class` (its width, 18rem by default), `classList` and
 * `style` go to the field, everything else to the input, `ref` included.
 */
export function GlassInput(props: GlassInputProps): JSX.Element {
  const [options, look, local, rest] = splitProps(
    mergeProps({ size: 'md', clearable: true, clearLabel: 'Clear' } as const, props),
    // `clearable` says nothing to createInput: a field whose clear button comes back is made again, to find it.
    ['size', 'live', 'tier', 'tint', 'blur', 'shake', 'optics', 'clearable'],
    outsideKeys,
    [
      'value',
      'defaultValue',
      'backdrop',
      'start',
      'end',
      'clearLabel',
      'inputClass',
      'onInput',
      'onValueChange',
      'ref',
    ],
  )
  let field: HTMLDivElement | undefined
  let input: HTMLInputElement | undefined
  useMade(
    () => field,
    () => ({ ...options, backdrop: sourceOf(local.backdrop) }),
    createInput,
  )
  const settle = keep(
    () => input,
    () => local.value,
  )
  const changed = (event: InputEvent & { currentTarget: HTMLInputElement; target: HTMLInputElement }): void => {
    const { value } = event.currentTarget
    hear(local.onInput, event)
    local.onValueChange?.(value)
    settle()
  }
  // The attribute is what it starts with, and what a form reset goes back to.
  const first = untrack(() => local.value ?? local.defaultValue)
  const attribute = first === undefined ? {} : { 'attr:value': String(first) }
  // The clear button is out from the first paint when there is text to start with.
  const filled = (): boolean => String(local.value ?? local.defaultValue ?? '') !== ''
  const before = children(() => local.start)
  const after = children(() => local.end)
  return (
    <div
      data-glass-input=""
      data-glass-size={options.size}
      data-filled={options.clearable && filled() ? '' : undefined}
      {...outside(look)}
      ref={(node) => {
        field = node
      }}
    >
      <Show when={given(before())}>
        <span data-glass-start="">{before()}</span>
      </Show>
      <input
        type="text"
        {...rest}
        {...outside({ class: local.inputClass })}
        {...attribute}
        onInput={changed}
        ref={(node) => {
          input = node
          give(local.ref, node)
        }}
      />
      <Show when={given(after())}>
        <span data-glass-end="">{after()}</span>
      </Show>
      <Show when={options.clearable}>
        <button
          type="button"
          data-glass-clear=""
          data-glass-drop=""
          aria-label={local.clearLabel}
          aria-hidden={filled() ? undefined : 'true'}
          tabindex={filled() ? undefined : -1}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.25"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M7 7l10 10M17 7 7 17" />
          </svg>
        </button>
      </Show>
    </div>
  )
}

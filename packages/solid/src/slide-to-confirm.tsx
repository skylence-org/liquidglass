import { createSlideToConfirm, type SlideSize } from '@skylence-ai/liquidglass'
import {
  children,
  createEffect,
  createMemo,
  mergeProps,
  Show,
  splitProps,
  untrack,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { give, textOf } from './field.ts'
import { useMade } from './made.ts'

export type GlassSlideToConfirmProps = Omit<ComponentProps<'div'>, 'children' | 'color'> & {
  /** The instruction (text), written in the track and used as the slider's name: "Slide to send $240". */
  children: string | number | (string | number)[]
  /** Runs once the thumb reaches the end. Return a promise to stay pending until it settles. */
  onConfirm: () => unknown
  /** Called when `onConfirm` throws or rejects; the thumb springs back to the start. */
  onConfirmError?: ((error: unknown) => void) | undefined
  /** Written beside the spinner while `onConfirm` runs. */
  pendingLabel?: string | undefined
  /** Written beside the check once it succeeds. */
  successLabel?: string | undefined
  /** Replaces the instruction after a failure, until the next slide. */
  errorLabel?: string | undefined
  /** Share of the track the thumb must pass before letting go confirms. The end itself confirms without letting go. Default 0.9. */
  threshold?: number | undefined
  /** Milliseconds after a success before the track opens again. 0 (the default) stays confirmed. */
  resetAfter?: number | undefined
  /** Nudge the thumb every few seconds until it has been touched. Default true. */
  hint?: boolean | undefined
  /** The label is dim and a band of light crosses it again and again. false leaves the label plain. Default true. */
  shimmer?: boolean | undefined
  /** The thumb's idle icon (default: a chevron). It fades to the check instead of bending into it. */
  icon?: JSX.Element
  /** The track's height: `sm` 40, `md` 48 (the default), `lg` 56 or `xl` 96 px. */
  size?: SlideSize | undefined
  /** The fill the thumb pulls behind it, and the success: a hex, rgb() or named colour. Default #3291FF. */
  color?: string | undefined
  /** The text and icon colour on the fill. Default white. */
  ink?: string | undefined
  /** false leaves the track bare: the thumb pulls no fill behind it, and `color` colours the success alone. */
  fill?: boolean | undefined
  /** The held thumb's rim mirrors the page around the track: a colourful neighbour lights the rim that faces it, and the icon glows. Default false. */
  mirror?: boolean | undefined
  disabled?: boolean | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: 'css' | 'webgl2' | undefined
}

/** The element and its glass, which is made with the icon or without one for good: the core reads that once. */
function Track(props: GlassSlideToConfirmProps): JSX.Element {
  const [options, says, local, rest] = splitProps(
    mergeProps({ size: 'md' } as const, props),
    ['size', 'tier'],
    [
      'pendingLabel',
      'successLabel',
      'errorLabel',
      'threshold',
      'resetAfter',
      'hint',
      'shimmer',
      'color',
      'ink',
      'fill',
      'mirror',
      'disabled',
    ],
    ['onConfirm', 'onConfirmError', 'icon', 'children', 'ref'],
  )
  let element: HTMLDivElement | undefined
  const content = children(() => local.children)
  const text = createMemo(() => textOf(content()).trim())
  // Everything but what the glass is built from (its size, tier and icon): told as it changes.
  const told = () => ({
    text: text(),
    pendingLabel: says.pendingLabel,
    successLabel: says.successLabel,
    errorLabel: says.errorLabel,
    threshold: says.threshold,
    resetAfter: says.resetAfter,
    hint: says.hint,
    shimmer: says.shimmer,
    color: says.color,
    ink: says.ink,
    fill: says.fill,
    mirror: says.mirror,
    disabled: says.disabled,
  })
  const made = useMade(
    () => element,
    () => ({ ...options }),
    (node, now) => {
      // (An icon of yours is a child of the element that the glass moves into the thumb.)
      const icon = node.querySelector<HTMLElement>(':scope > [data-glass-slide-icon]')
      return createSlideToConfirm(node, {
        ...now,
        ...(icon === null ? {} : { icon }),
        // Read as the thumb arrives, not as the glass was made.
        onConfirm: () => local.onConfirm(),
        onConfirmError: (error) => local.onConfirmError?.(error),
      })
    },
  )
  createEffect(() => {
    made()?.set(told())
  })
  // The glass builds its markup in place of what is written here: Solid only puts the first text there.
  const first = untrack(text)
  return (
    <div
      {...rest}
      ref={(node) => {
        element = node
        give(local.ref, node)
      }}
      data-glass-slide-confirm=""
      data-glass-size={options.size}
    >
      {first}
      {untrack(() => 'icon' in props) ? <span data-glass-slide-icon="">{local.icon}</span> : null}
    </div>
  )
}

/**
 * A slide to confirm made of glass, after Liquid Glass UI's GlassSlideToConfirm: drag the thumb to
 * the end to run one deliberate action; let go early and it springs back. A native range input
 * inside it takes focus, the keys (arrows in tenths, Home, End, a held Space or Enter) and the
 * accessibility tree. `onConfirm` may return a promise: the track stays pending until it settles.
 * The markup is built by the glass once it is on the page; until then (and without a script) the
 * instruction is its text. Props other than those below go to the element.
 */
export function GlassSlideToConfirm(props: GlassSlideToConfirmProps): JSX.Element {
  const [local, rest] = splitProps(props, ['icon'])
  const icon = children(() => local.icon)
  const custom = createMemo(() => {
    const now = icon()
    return now !== undefined && now !== null && now !== false
  })
  return (
    <Show when={custom()} fallback={<Track {...rest} />}>
      <Track {...rest} icon={icon()} />
    </Show>
  )
}

<script lang="ts">
  import { createSlideToConfirm, type GlassSlideToConfirm as SlideToConfirm } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { inlineStyle } from './glass.js'
  import { made, stable } from './made.svelte.js'
  import type { GlassSlideToConfirmProps } from './popups.js'

  /**
   * A slide to confirm made of glass, after Liquid Glass UI's GlassSlideToConfirm: drag the thumb to
   * the end to run one deliberate action; let go early and it springs back. A native range input
   * inside it takes focus, the keys (arrows in tenths, Home, End, a held Space or Enter) and the
   * accessibility tree. `onConfirm` may return a promise: the track stays pending until it settles.
   * The markup is built by the glass once it is on the page; until then (and without a script) the
   * instruction is its text. Every other attribute goes to the element.
   */
  let {
    label,
    onConfirm,
    onConfirmError,
    pendingLabel,
    successLabel,
    errorLabel,
    threshold,
    resetAfter,
    hint,
    shimmer,
    icon,
    size = 'md',
    color,
    ink,
    fill,
    mirror,
    disabled,
    tier,
    style,
    ref = $bindable(null),
    ...rest
  }: GlassSlideToConfirmProps = $props()

  /** What is told to the glass as it changes; it is made again for the rest (`size`, `tier`, an icon). */
  const told = (): Parameters<SlideToConfirm['set']>[0] => ({
    text: label,
    pendingLabel,
    successLabel,
    errorLabel,
    threshold,
    resetAfter,
    hint,
    shimmer,
    color,
    ink,
    fill,
    mirror,
    disabled,
  })
  const built = stable(() => ({ size, tier }))
  let slide: SlideToConfirm | null = null
  $effect(() => {
    const now = told()
    slide?.set(now)
  })
  // The instruction as the server renders it: from then on the glass writes it.
  const first = untrack(() => label)
  const firstStyle = untrack(() => style)
</script>

<!-- (Keyed by the icon: the glass moves the icon's box into the thumb, so it comes and goes with the whole element.) -->
{#key icon === undefined}<div
    style={firstStyle}
    {...rest}
    data-glass-slide-confirm=""
    data-glass-size={size}
    bind:this={ref}
    {@attach made(
      built(),
      (node: HTMLElement, now) => {
        const mark = node.querySelector<HTMLElement>(':scope > [data-glass-slide-icon]')
        const made = createSlideToConfirm(node, {
          ...now,
          onConfirm: () => onConfirm(),
          onConfirmError: (error) => onConfirmError?.(error),
          ...(mark === null ? {} : { icon: mark }),
        })
        made.set(told())
        return made
      },
      (made) => {
        slide = made
      },
    )}
    {@attach inlineStyle(style)}
    >{first}{#if icon}<span data-glass-slide-icon="">{@render icon()}</span>{/if}</div
  >{/key}

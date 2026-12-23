import { createSlideToConfirm, type SlideSize } from '@skylence-ai/liquidglass'
import { defineComponent, h, onMounted, onUpdated, shallowRef } from 'vue'

import { useMade } from './made.ts'
import { carries, optional, withDefault, type PropsOf } from './props.ts'
import { textOf } from './text.ts'

/**
 * A slide to confirm made of glass, after Liquid Glass UI's GlassSlideToConfirm: drag the thumb to
 * the end to run one deliberate action; let go early and it springs back. A native range input
 * inside it takes focus, the keys (arrows in tenths, Home, End, a held Space or Enter) and the
 * accessibility tree. `@confirm` may return a promise: the track stays pending until it settles.
 * The default slot is the instruction, as text, and the slider's name; the `icon` slot is the thumb's
 * icon at rest (a chevron without it). The markup is built by the glass once it is on the page; until
 * then (and without a script) the instruction is its text. Attributes go to the element.
 */
export const GlassSlideToConfirm = defineComponent({
  name: 'GlassSlideToConfirm',
  props: {
    /** Runs once the thumb reaches the end (`@confirm`). Return a promise to stay pending until it settles. A prop and not an event, since what it returns is waited for. */
    onConfirm: { type: optional<() => unknown>(Function).type, required: true },
    /** Written beside the spinner while `confirm` runs. */
    pendingLabel: optional<string>(String),
    /** Written beside the check once it succeeds. */
    successLabel: optional<string>(String),
    /** Replaces the instruction after a failure, until the next slide. */
    errorLabel: optional<string>(String),
    /** Share of the track the thumb must pass before letting go confirms. The end itself confirms without letting go. Default 0.9. */
    threshold: optional<number>(Number),
    /** Milliseconds after a success before the track opens again. 0 (the default) stays confirmed. */
    resetAfter: optional<number>(Number),
    /** Nudge the thumb every few seconds until it has been touched. Default true. */
    hint: optional<boolean>(Boolean),
    /** The label is dim and a band of light crosses it again and again. false leaves the label plain. Default true. */
    shimmer: optional<boolean>(Boolean),
    /** The track's height: `sm` 40, `md` 48 (the default), `lg` 56 or `xl` 96 px. */
    size: withDefault<SlideSize>(String, 'md'),
    /** The fill the thumb pulls behind it, and the success: a hex, rgb() or named colour. Default #3291FF. */
    color: optional<string>(String),
    /** The text and icon colour on the fill. Default white. */
    ink: optional<string>(String),
    /** false leaves the track bare: the thumb pulls no fill behind it, and `color` colours the success alone. */
    fill: optional<boolean>(Boolean),
    /** The held thumb's rim mirrors the page around the track: a colourful neighbour lights the rim that faces it, and the icon glows. Default false. */
    mirror: optional<boolean>(Boolean),
    disabled: optional<boolean>(Boolean),
    /** The highest tier to use: `webgl2` (the default) or `css`. */
    tier: optional<'css' | 'webgl2'>(String),
  },
  // The action threw or rejected; the thumb springs back to the start.
  emits: { confirmError: carries<unknown>() },
  setup(props, { emit, slots }) {
    const element = shallowRef<HTMLDivElement | null>(null)
    let text = ''
    // Everything but what the glass is built from (its size, tier and icon): told as it changes.
    const told = () => ({
      text,
      pendingLabel: props.pendingLabel,
      successLabel: props.successLabel,
      errorLabel: props.errorLabel,
      threshold: props.threshold,
      resetAfter: props.resetAfter,
      hint: props.hint,
      shimmer: props.shimmer,
      color: props.color,
      ink: props.ink,
      fill: props.fill,
      mirror: props.mirror,
      disabled: props.disabled,
    })
    const made = useMade(
      element,
      () => ({ size: props.size, tier: props.tier }),
      (node, options) => {
        // (An icon of yours is a child of the element that the glass moves into the thumb.)
        const icon = node.querySelector<HTMLElement>(':scope > [data-glass-slide-icon]')
        const slide = createSlideToConfirm(node, {
          ...options,
          ...(icon === null ? {} : { icon }),
          // Read as the thumb arrives, not as the glass was made.
          onConfirm: () => props.onConfirm(),
          onConfirmError: (error) => {
            emit('confirmError', error)
          },
        })
        slide.set(told())
        return slide
      },
    )
    const tell = (): void => {
      made.value?.set(told())
    }
    onMounted(tell)
    onUpdated(tell)
    return () => {
      const icon = slots['icon']?.() ?? []
      const custom = icon.length > 0
      text = textOf(slots['default']?.() ?? []).trim()
      // (Keyed by the icon: the glass moves the icon's box out of the element, so Vue must not remove it from there.)
      return h(
        'div',
        {
          key: custom ? 'icon' : 'plain',
          ref: element,
          'data-glass-slide-confirm': '',
          'data-glass-size': props.size,
        },
        [text, ...(custom ? [h('span', { 'data-glass-slide-icon': '' }, icon)] : [])],
      )
    }
  },
})

export type GlassSlideToConfirmProps = PropsOf<typeof GlassSlideToConfirm>

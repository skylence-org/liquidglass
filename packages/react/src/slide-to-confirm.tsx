import { createSlideToConfirm, type GlassSlideToConfirm as Slide, type SlideSize } from '@skylence-ai/liquidglass'
import {
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'

import { useRefs } from './use-glass.ts'

export type GlassSlideToConfirmProps = Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'onError' | 'color'> & {
  ref?: Ref<HTMLDivElement> | undefined
  /** The instruction, written in the track and used as the slider's name: "Slide to send $240". */
  children: string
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
  icon?: ReactNode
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

type Live = Pick<GlassSlideToConfirmProps, 'onConfirm' | 'onConfirmError'>
type Settable = Omit<GlassSlideToConfirmProps, 'children' | 'onConfirm' | 'onConfirmError' | 'icon' | 'size' | 'tier'>

/** The glass of the element, made again when what it is built from changes (`size`, `tier`, an icon); every other prop goes through `set`. */
function useSlide(
  element: RefObject<HTMLDivElement | null>,
  text: string,
  live: RefObject<Live>,
  built: { size: SlideSize; tier: 'css' | 'webgl2' | undefined; custom: boolean },
  settable: Settable,
): void {
  const slide = useRef<Slide | null>(null)
  const { size, tier, custom } = built
  useEffect(() => {
    const node = element.current
    const icon = custom ? (node?.querySelector<HTMLElement>(':scope > [data-glass-slide-icon]') ?? null) : null
    const made =
      node === null
        ? null
        : createSlideToConfirm(node, {
            onConfirm: () => live.current.onConfirm(),
            onConfirmError: (error) => live.current.onConfirmError?.(error),
            size,
            tier,
            // (A custom icon is a child of the element that the glass moves into the thumb.)
            ...(icon === null ? {} : { icon }),
          })
    slide.current = made
    return () => {
      made?.destroy()
      slide.current = null
    }
  }, [element, live, size, tier, custom])
  useEffect(() => {
    slide.current?.set({ ...settable, text })
  })
}

const SETTABLE = [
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
] as const

/** The props the glass takes through `set`, and the rest, which go to the element. */
function split(all: Record<string, unknown>): { settable: Settable; props: Record<string, unknown> } {
  const props = { ...all }
  const settable: Record<string, unknown> = {}
  for (const key of SETTABLE) {
    settable[key] = props[key]
    delete props[key]
  }
  return { settable, props }
}

/**
 * A slide to confirm made of glass, after Liquid Glass UI's GlassSlideToConfirm: drag the thumb to
 * the end to run one deliberate action; let go early and it springs back. A native range input
 * inside it takes focus, the keys (arrows in tenths, Home, End, a held Space or Enter) and the
 * accessibility tree. `onConfirm` may return a promise: the track stays pending until it settles.
 * The markup is built by the glass once it is on the page; until then (and without a script) the
 * instruction is its text. Props other than those below go to the element.
 */
export function GlassSlideToConfirm({
  children,
  onConfirm,
  onConfirmError,
  icon,
  size = 'md',
  tier,
  ref,
  ...rest
}: GlassSlideToConfirmProps): ReactElement {
  const element = useRef<HTMLDivElement | null>(null)
  // The latest callbacks, read when they are called: a new function each render rebuilds nothing.
  const live = useRef<Live>({ onConfirm, onConfirmError })
  live.current = { onConfirm, onConfirmError }
  const custom = icon !== undefined && icon !== null && icon !== false
  const { settable, props } = split(rest)
  useSlide(element, children, live, { size, tier, custom }, settable)
  return (
    // (Keyed by the icon: the glass moves the icon's box out of the element, so React must not remove it from there.)
    <div
      key={custom ? 'icon' : 'plain'}
      {...props}
      ref={useRefs(element, ref)}
      data-glass-slide-confirm=""
      data-glass-size={size}
      suppressHydrationWarning
    >
      {children}
      {custom && <span data-glass-slide-icon="">{icon}</span>}
    </div>
  )
}

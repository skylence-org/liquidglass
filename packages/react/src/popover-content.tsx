import {
  createPopover,
  type Align,
  type BackdropSource,
  type GlassOptics,
  type GlassPopover as Controller,
  type GlassPopoverOptions,
  type Side,
} from '@skylence-ai/liquidglass'
import { useEffect, useLayoutEffect, useRef, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

import { useKeptFocus } from './kept-focus.ts'
import { usePopover, type PopoverState } from './popover-context.ts'
import { sourceOf, useRefs, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassPopoverContentProps = {
  /** The glass's tint (0 to 1, default 0.6). */
  tint?: number | undefined
  /** The glass's frost in CSS px (default 10.25). */
  blur?: number | undefined
  optics?: GlassOptics | undefined
  /** The picture of the page behind it (the webgl2 tier); without one it is the css material. */
  backdrop?: SourceBackdrop
  live?: boolean | undefined
  tier?: UseGlassOptions['tier']
  /** Which side of the trigger it lies on (default `bottom`); it flips when there is no room. */
  side?: Side | undefined
  /** How it lines up along that side (default `center`). */
  align?: Align | undefined
  /** The gap between the trigger and the popover, in px (default 8). */
  sideOffset?: number | undefined
  alignOffset?: number | undefined
  /** Lies over the trigger instead of beside it: `edge` or `center`. */
  over?: 'edge' | 'center' | undefined
  /** Which way it comes into place: up from below (`bottom`, the default) or down from above (`top`). */
  from?: 'top' | 'bottom' | undefined
  closeOnEscape?: boolean | undefined
  /** A press outside, focus moving on and Tab out ask to close it (default true); `false` keeps it open through all three. */
  closeOnOutsidePress?: boolean | undefined
  ref?: Ref<HTMLDivElement> | undefined
} & ComponentPropsWithoutRef<'div'>

type Look = Omit<GlassPopoverContentProps, 'ref' | keyof ComponentPropsWithoutRef<'div'>>

/** The core options: only what was given, so the core's own defaults stay. */
function coreOptions(
  trigger: HTMLElement,
  look: Look,
  latest: { current: { popover: PopoverState } },
): GlassPopoverOptions {
  const { tint, blur, optics, backdrop, live, tier, side, align, sideOffset, alignOffset, over, from } = look
  const { closeOnEscape, closeOnOutsidePress } = look
  const source: BackdropSource | undefined = sourceOf(backdrop)
  return {
    trigger,
    ...(tint === undefined ? {} : { tint }),
    ...(blur === undefined ? {} : { blur }),
    ...(optics === undefined ? {} : { optics }),
    ...(source === undefined ? {} : { backdrop: source }),
    ...(live === undefined ? {} : { live }),
    ...(tier === undefined ? {} : { tier }),
    ...(side === undefined ? {} : { side }),
    ...(align === undefined ? {} : { align }),
    ...(sideOffset === undefined ? {} : { sideOffset }),
    ...(alignOffset === undefined ? {} : { alignOffset }),
    ...(over === undefined ? {} : { over }),
    ...(from === undefined ? {} : { from }),
    ...(closeOnEscape === undefined ? {} : { closeOnEscape }),
    ...(closeOnOutsidePress === undefined ? {} : { closeOnOutsidePress }),
    // The trigger's press is the owner's to answer: the core only asks.
    onToggle: (next) => {
      latest.current.popover.change(next, { reason: 'trigger' })
      return false
    },
    onDismiss: (dismissal) => latest.current.popover.dismiss({ reason: dismissal.reason }),
  }
}

/** The core popover on the element, for as long as it is mounted; shown and closed with `popover.open`. */
function usePane(element: { current: HTMLDivElement | null }, popover: PopoverState, look: Look): void {
  const controller = useRef<Controller | null>(null)
  // What the popover calls back into is the latest render's.
  const latest = useRef({ popover })
  const kept = useKeptFocus()

  useLayoutEffect(() => {
    latest.current = { popover }
  })
  const { trigger } = popover
  const { tint, blur, backdrop, live, tier, side, align, sideOffset, alignOffset, over, from } = look
  const { closeOnEscape, closeOnOutsidePress } = look
  const optics = look.optics === undefined ? undefined : JSON.stringify(look.optics)
  useEffect(() => {
    const node = element.current
    const made = node === null || trigger === null ? null : createPopover(node, coreOptions(trigger, look, latest))
    controller.current = made
    if (latest.current.popover.open) made?.show()
    kept.give(node)
    return () => {
      kept.destroy(node, made)
      controller.current = null
    }
    // `look` as a whole changes every render: what it holds is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    element,
    trigger,
    tint,
    blur,
    optics,
    backdrop,
    live,
    tier,
    side,
    align,
    sideOffset,
    alignOffset,
    over,
    from,
    closeOnEscape,
    closeOnOutsidePress,
  ])
  useEffect(() => {
    if (popover.open) controller.current?.show()
    else controller.current?.close()
  }, [popover.open])
}

/**
 * The popover itself: placed against its trigger, 18rem wide (`className` or `width` for another), never a scroll box
 * itself (the glass is drawn a little past its edge): long content scrolls in an element of its own inside. It is
 * rendered shut and shown by the browser (the top layer) when the popover opens.
 */
// (One line over the limit with its tempo.)
// oxlint-disable-next-line eslint/max-lines-per-function
export function GlassPopoverContent({
  children,
  tint,
  blur,
  optics,
  backdrop,
  live,
  tier,
  side,
  align,
  sideOffset,
  alignOffset,
  over,
  from,
  closeOnEscape,
  closeOnOutsidePress,
  ref,
  ...props
}: GlassPopoverContentProps): ReactElement {
  const popover = usePopover()
  const element = useRef<HTMLDivElement | null>(null)
  usePane(element, popover, {
    tint,
    blur,
    optics,
    backdrop,
    live,
    tier,
    side,
    align,
    sideOffset,
    alignOffset,
    over,
    from,
    closeOnEscape,
    closeOnOutsidePress,
  })
  return (
    <div
      id={popover.id}
      popover="manual"
      data-glass-popup="popover"
      data-glass-card=""
      data-glass-tempo={popover.tempo}
      role="dialog"
      tabIndex={-1}
      {...props}
      ref={useRefs(element, ref)}
    >
      {children}
    </div>
  )
}

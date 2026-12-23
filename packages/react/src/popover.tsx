import type { GlassTempo } from '@skylence-ai/liquidglass'
import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  useMemo,
  useState,
  type ComponentPropsWithoutRef,
  type ComponentPropsWithRef,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react'

import { GlassButton, type GlassButtonProps } from './button.tsx'
import { PopoverContext, usePopover, type GlassPopoverChange, type PopoverState } from './popover-context.ts'
import { useRefs } from './use-glass.ts'
import { useOpenState } from './use-open.ts'

export type { GlassPopoverChange, GlassPopoverReason } from './popover-context.ts'

export type GlassPopoverProps = {
  children?: ReactNode
  /** Whether it is open (controlled): change it from `onOpenChange`. */
  open?: boolean | undefined
  /** Whether it starts open (uncontrolled). */
  defaultOpen?: boolean | undefined
  /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a close part. */
  onOpenChange?: ((open: boolean, details: GlassPopoverChange) => void) | undefined
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  tempo?: GlassTempo | undefined
}

/**
 * A small surface of glass that opens against its button, after Liquid Glass UI's GlassPopover: a `popover` element in
 * the top layer, placed against the trigger and flipped when there is no room, over the live page. Open it with the
 * trigger, `open` or `defaultOpen`.
 *
 *     <GlassPopover>
 *       <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
 *       <GlassPopoverContent>
 *         <GlassPopoverTitle>Remind me</GlassPopoverTitle>
 *         <GlassPopoverClose>In an hour</GlassPopoverClose>
 *       </GlassPopoverContent>
 *     </GlassPopover>
 */
export function GlassPopover({
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  tempo,
}: GlassPopoverProps): ReactElement {
  const state = useOpenState<GlassPopoverChange>({ open, defaultOpen, onOpenChange })
  const id = useId()
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  const triggerRef = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return null
      },
      set current(node) {
        setTrigger(node)
      },
    }),
    [],
  )
  const value = useMemo<PopoverState>(
    () => ({ open: state.open, id, trigger, triggerRef, tempo, change: state.change, dismiss: state.dismiss }),
    [state.open, id, trigger, triggerRef, tempo, state.change, state.dismiss],
  )
  return <PopoverContext value={value}>{children}</PopoverContext>
}

export type GlassPopoverTriggerProps = GlassButtonProps & {
  /** Put the trigger on the single child element (your own button) instead of a GlassButton. */
  asChild?: boolean | undefined
}

/** The button the popover lies against: a GlassButton, with its props (`asChild` puts it on your own element). */
export function GlassPopoverTrigger({
  children,
  asChild = false,
  ref,
  ...props
}: GlassPopoverTriggerProps): ReactElement {
  const popover = usePopover()
  const child = asChild ? Children.only(children) : null
  const own = isValidElement<ComponentPropsWithRef<'button'>>(child) ? child : null
  const trigger = useRefs(popover.triggerRef, own === null ? ref : own.props.ref)
  const aria = { 'aria-haspopup': 'dialog', 'aria-expanded': popover.open, 'aria-controls': popover.id } as const
  if (own !== null) return cloneElement(own, { ...aria, ref: trigger })
  return (
    <GlassButton {...aria} {...props} ref={trigger}>
      {children}
    </GlassButton>
  )
}

/** Names the popover (an `h2`). */
export function GlassPopoverTitle(props: ComponentPropsWithoutRef<'h2'>): ReactElement {
  return <h2 data-glass-popover-title="" {...props} />
}

/** Says what the popover is for (a `p`). */
export function GlassPopoverDescription(props: ComponentPropsWithoutRef<'p'>): ReactElement {
  return <p data-glass-popover-description="" {...props} />
}

export type GlassPopoverCloseProps = {
  /** `quiet`: a soft button in the popover's own tone. `solid`: the main action. */
  variant?: 'quiet' | 'solid' | undefined
} & ComponentPropsWithoutRef<'button'>

/** A button that closes the popover; `onClick` runs first (`preventDefault()` keeps it open). */
export function GlassPopoverClose({
  variant = 'quiet',
  onClick,
  type = 'button',
  ...props
}: GlassPopoverCloseProps): ReactElement {
  const popover = usePopover()
  const click = (event: MouseEvent<HTMLButtonElement>): void => {
    onClick?.(event)
    if (!event.defaultPrevented) popover.dismiss({ reason: 'close' })
  }
  // (Held: the core leaves this part to its owner, since React runs its click after the core's.)
  return (
    <button
      data-glass-popover-close=""
      data-glass-popover-hold=""
      data-variant={variant}
      type={type}
      {...props}
      onClick={click}
    />
  )
}

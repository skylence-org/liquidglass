import { createPopover } from '@skylence-ai/liquidglass'
import { createContext, mergeProps, splitProps, useContext, type ComponentProps, type JSX } from 'solid-js'

import { give, hear } from './field.ts'
import { lookKeys, usePane, usePopup, type Popup, type PopupContentProps, type PopupProps } from './popup.ts'
import { Trigger, type TriggerProps } from './trigger.tsx'

export type { PopupChange as GlassPopoverChange, PopupReason as GlassPopoverReason } from './popup.ts'

const PopoverContext = createContext<Popup>()

function usePopover(): Popup {
  const popover = useContext(PopoverContext)
  if (popover === undefined) throw new Error('A GlassPopover part must be inside a GlassPopover.')
  return popover
}

export type GlassPopoverProps = PopupProps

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
export function GlassPopover(props: GlassPopoverProps): JSX.Element {
  return <PopoverContext.Provider value={usePopup(props, 'popover')}>{props.children}</PopoverContext.Provider>
}

export type GlassPopoverTriggerProps = TriggerProps

/** The button the popover lies against: a GlassButton, with its props (`as` makes it an element or a component of your own). */
export function GlassPopoverTrigger(props: GlassPopoverTriggerProps): JSX.Element {
  const popover = usePopover()
  return (
    <Trigger
      given={props}
      marks={{ 'aria-haspopup': 'dialog', 'aria-expanded': popover.open(), 'aria-controls': popover.id }}
      take={popover.take}
      leave={popover.leave}
    />
  )
}

export type GlassPopoverContentProps = PopupContentProps & {
  /** Lies over the trigger instead of beside it: `edge` or `center`. */
  over?: 'edge' | 'center' | undefined
  /** Which way it comes into place: up from below (`bottom`, the default) or down from above (`top`). */
  from?: 'top' | 'bottom' | undefined
}

/**
 * The popover itself: placed against its trigger, 18rem wide (a class or a style for another), never a scroll box
 * itself (the glass is drawn a little past its edge): long content scrolls in an element of its own inside. It is
 * rendered shut and shown by the browser (the top layer) when the popover opens.
 */
export function GlassPopoverContent(props: GlassPopoverContentProps): JSX.Element {
  const [look, local, rest] = splitProps(props, [...lookKeys, 'over', 'from'], ['ref'])
  const popover = usePopover()
  let element: HTMLDivElement | undefined
  usePane(
    () => element,
    popover,
    () => ({ ...look }),
    (node, options, trigger) => {
      const pane = createPopover(node, {
        ...options,
        trigger,
        // The trigger's press is the owner's to answer: the core only asks.
        onToggle: (next) => {
          popover.change(next, { reason: 'trigger' })
          return false
        },
        onDismiss: ({ reason }) => popover.dismiss({ reason }),
      })
      return {
        show: () => {
          pane.show()
        },
        close: () => {
          pane.close()
        },
        destroy: () => {
          pane.destroy()
        },
      }
    },
  )
  return (
    <div
      id={popover.id}
      popover="manual"
      data-glass-popup="popover"
      data-glass-card=""
      data-glass-tempo={popover.tempo()}
      role="dialog"
      tabindex={-1}
      {...rest}
      ref={(node) => {
        element = node
        give(local.ref, node)
      }}
    />
  )
}

/** Names the popover (an `h2`). */
export function GlassPopoverTitle(props: ComponentProps<'h2'>): JSX.Element {
  return <h2 data-glass-popover-title="" {...props} />
}

/** Says what the popover is for (a `p`). */
export function GlassPopoverDescription(props: ComponentProps<'p'>): JSX.Element {
  return <p data-glass-popover-description="" {...props} />
}

export type GlassPopoverCloseProps = {
  /** `quiet`: a soft button in the popover's own tone. `solid`: the main action. */
  variant?: 'quiet' | 'solid' | undefined
} & ComponentProps<'button'>

/** A button that closes the popover; `onClick` runs first (`preventDefault()` keeps it open). */
export function GlassPopoverClose(props: GlassPopoverCloseProps): JSX.Element {
  const [local, rest] = splitProps(mergeProps({ variant: 'quiet', type: 'button' } as const, props), [
    'variant',
    'onClick',
  ])
  const popover = usePopover()
  // (Held: the core leaves this part to its owner, since Solid runs its click after the core's.)
  return (
    <button
      data-glass-popover-close=""
      data-glass-popover-hold=""
      data-variant={local.variant}
      {...rest}
      onClick={(event) => {
        hear(local.onClick, event)
        if (!event.defaultPrevented) popover.dismiss({ reason: 'close' })
      }}
    />
  )
}

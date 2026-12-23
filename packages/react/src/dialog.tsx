import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'

import { GlassButton, type GlassButtonProps } from './button.tsx'
import { DialogContext, useDialog, type DialogState, type GlassDialogChange } from './dialog-context.ts'
import { useRefs } from './use-glass.ts'
import { useOwnOpen } from './use-open.ts'

export type { GlassDialogChange, GlassDialogReason } from './dialog-context.ts'

export type GlassDialogProps = {
  children?: ReactNode
  /** Whether it is open (controlled): change it from `onOpenChange`. */
  open?: boolean | undefined
  /** Whether it starts open (uncontrolled). */
  defaultOpen?: boolean | undefined
  /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a close part, a form. */
  onOpenChange?: ((open: boolean, details: GlassDialogChange) => void) | undefined
  /**
   * `true` (the default): over the page, in the top layer, the page inert and held still. `false`: beside the page,
   * nothing dimmed. `'trap-focus'`: the page stays live, Tab stays inside, the page is dimmed (pair it with `inline`).
   */
  modal?: boolean | 'trap-focus' | undefined
  /**
   * An alert dialog, for a question that must be answered ("Delete this board?"): always modal, a press outside does
   * not close it, the pane is narrower, and focus starts on its first Close part, the least destructive answer.
   */
  alert?: boolean | undefined
}

/**
 * A dialog made of glass, after Liquid Glass UI's GlassDialog: a pane of card glass frosted further that rises in the
 * middle of the page over a dim, laid out as the Alerts page of Apple's Human Interface Guidelines. A real
 * `<dialog>`: the browser gives the top layer, the inert page and the focus trap, and the core adds the held scroll,
 * Escape, Command-Period and the press outside (createDialog). Open it with the trigger, `open` or `defaultOpen`.
 *
 *     <GlassDialog>
 *       <GlassDialogTrigger>Rename</GlassDialogTrigger>
 *       <GlassDialogContent>
 *         <GlassDialogTitle>Rename Board</GlassDialogTitle>
 *         <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
 *         <GlassDialogFooter>
 *           <GlassDialogClose>Cancel</GlassDialogClose>
 *           <GlassDialogClose variant="solid">Save</GlassDialogClose>
 *         </GlassDialogFooter>
 *       </GlassDialogContent>
 *     </GlassDialog>
 */
export function GlassDialog({
  children,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal = true,
  alert = false,
}: GlassDialogProps): ReactElement {
  const [state, setState] = useOwnOpen(defaultOpen)
  const open = openProp ?? state
  const made = useId()
  const [named, name] = useState<string | undefined>()
  const id = named ?? made
  const trigger = useRef<HTMLElement | null>(null)
  const returnValue = useRef('')
  const controlled = openProp !== undefined
  const change = useCallback(
    (next: boolean, details: GlassDialogChange): void => {
      returnValue.current = details.returnValue
      if (!controlled) setState(next)
      onOpenChange?.(next, details)
    },
    [controlled, onOpenChange, setState],
  )
  const dismiss = useCallback(
    (dismissal: { reason: GlassDialogChange['reason']; returnValue: string }): boolean | undefined => {
      change(false, dismissal)
      return controlled ? false : undefined
    },
    [change, controlled],
  )
  const value = useMemo<DialogState>(
    () => ({ open, alert, modal: alert ? true : modal, id, name, trigger, returnValue, change, dismiss }),
    [open, alert, modal, id, change, dismiss],
  )
  return <DialogContext value={value}>{children}</DialogContext>
}

export type GlassDialogTriggerProps = GlassButtonProps & {
  /** Put the trigger on the single child element (your own button) instead of a GlassButton. */
  asChild?: boolean | undefined
}

/** The button that opens the dialog: a GlassButton, with its props (`asChild` puts it on your own element). */
export function GlassDialogTrigger({
  children,
  asChild = false,
  onClick,
  ref,
  ...props
}: GlassDialogTriggerProps): ReactElement {
  const dialog = useDialog()
  const child = asChild ? Children.only(children) : null
  const own = isValidElement<ComponentPropsWithRef<'button'>>(child) ? child : null
  // The trigger is the element the visitor presses, so a press on it is never a press outside (modal={false}).
  const trigger = useRefs(dialog.trigger, own === null ? ref : own.props.ref)
  const click = (event: MouseEvent<HTMLButtonElement>): void => {
    onClick?.(event)
    if (!event.defaultPrevented) dialog.change(!dialog.open, { reason: 'trigger', returnValue: '' })
  }
  const aria = { 'aria-haspopup': 'dialog', 'aria-expanded': dialog.open, 'aria-controls': dialog.id } as const
  if (own !== null) {
    return cloneElement(own, {
      ...aria,
      ref: trigger,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        own.props.onClick?.(event)
        click(event)
      },
    })
  }
  return (
    <GlassButton {...aria} {...props} onClick={click} ref={trigger}>
      {children}
    </GlassButton>
  )
}

/** An icon over the title, at its leading edge, as a Mac shows the app's icon in an alert. */
export function GlassDialogIcon(props: ComponentPropsWithoutRef<'div'>): ReactElement {
  return <div aria-hidden data-glass-dialog-icon="" {...props} />
}

/** Names the dialog (an `h2`): what happened, in two lines at most. */
export function GlassDialogTitle(props: ComponentPropsWithoutRef<'h2'>): ReactElement {
  return <h2 data-glass-dialog-title="" {...props} />
}

/** Says what the title cannot (a `p`): short, in whole sentences, and only when it adds something. */
export function GlassDialogDescription(props: ComponentPropsWithoutRef<'p'>): ReactElement {
  return <p data-glass-dialog-description="" {...props} />
}

export type GlassDialogFooterProps = {
  /** `true` stacks the answers always, `false` keeps them in a row. Default: stacked from three. */
  stack?: boolean | undefined
} & ComponentPropsWithoutRef<'div'>

/**
 * The answers, at the end of the pane, no more than three. Write them in the order of a row: Cancel first, the main
 * action last. One or two sit side by side, one width each, the main one trailing; two that do not fit, or three, stack,
 * the main one on top and Cancel at the bottom.
 */
export function GlassDialogFooter({ stack, ...props }: GlassDialogFooterProps): ReactElement {
  return <div data-glass-dialog-footer="" data-stack={stack === undefined ? undefined : String(stack)} {...props} />
}

export type GlassDialogCloseProps = {
  /**
   * `quiet`: a soft button in the pane's own tone (Cancel, and every other answer). `solid`: the main action, in
   * Apple's blue. `destructive`: Apple's red, for an answer that destroys something the visitor did not set out to
   * destroy ("Don't Save").
   */
  variant?: 'quiet' | 'solid' | 'destructive' | undefined
  /** Runs when it is pressed; one that returns a Promise keeps the dialog open until it settles (the button is `data-pending`). */
  action?: ((event: MouseEvent<HTMLButtonElement>) => unknown) | undefined
} & ComponentPropsWithoutRef<'button'>

/**
 * A button that closes the dialog; `onClick` runs as it does (`preventDefault()` keeps it open). Its `value` is
 * reported as the `returnValue` of `onOpenChange`. With `type="submit"` inside a `<form method="dialog">` it submits
 * the form instead, and the form closes the dialog once it is valid.
 */
export function GlassDialogClose({
  variant = 'quiet',
  action,
  onClick,
  type = 'button',
  value,
  ...props
}: GlassDialogCloseProps): ReactElement {
  const dialog = useDialog()
  const [pending, setPending] = useState(false)
  const answer = typeof value === 'string' ? value : ''
  const run = async (result: unknown): Promise<void> => {
    setPending(true)
    try {
      await result
      dialog.dismiss({ reason: 'close', returnValue: answer })
    } catch {
      // The action failed: the dialog stays open for another try.
    } finally {
      setPending(false)
    }
  }
  const click = (event: MouseEvent<HTMLButtonElement>): void => {
    onClick?.(event)
    if (event.defaultPrevented || type === 'submit') return
    const result = action?.(event)
    if (result instanceof Promise) void run(result)
    else dialog.dismiss({ reason: 'close', returnValue: answer })
  }
  return (
    <button
      data-glass-dialog-close=""
      data-glass-dialog-hold=""
      data-variant={variant}
      data-pending={pending ? '' : undefined}
      type={type}
      value={value}
      {...props}
      onClick={click}
    />
  )
}

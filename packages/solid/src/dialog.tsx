import { createSignal, createUniqueId, mergeProps, splitProps, untrack, type ComponentProps, type JSX } from 'solid-js'

import { DialogContext, useDialog, type GlassDialogChange } from './dialog-context.ts'
import { hear } from './field.ts'
import { Trigger, type TriggerProps } from './trigger.tsx'

export type { GlassDialogChange, GlassDialogReason } from './dialog-context.ts'

export type GlassDialogProps = {
  children?: JSX.Element
  /** Whether it is open, for a dialog its owner keeps: change it from `onOpenChange`. */
  open?: boolean | undefined
  /** Whether it starts open, for one of its own. */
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
export function GlassDialog(props: GlassDialogProps): JSX.Element {
  const [own, setOwn] = createSignal(untrack(() => props.defaultOpen === true))
  const made = `glass-dialog-${createUniqueId()}`
  const [named, name] = createSignal<string | undefined>()
  let answer = ''
  const change = (next: boolean, details: GlassDialogChange): void => {
    answer = details.returnValue
    if (props.open === undefined) setOwn(next)
    props.onOpenChange?.(next, details)
  }
  return (
    <DialogContext.Provider
      value={{
        open: () => props.open ?? own(),
        alert: () => props.alert === true,
        modal: () => (props.alert === true ? true : (props.modal ?? true)),
        id: () => named() ?? made,
        name: (id) => {
          name(id)
        },
        trigger: {},
        answer: () => answer,
        change,
        dismiss: (dismissal) => {
          const controlled = props.open !== undefined
          change(false, dismissal)
          return controlled ? false : undefined
        },
      }}
    >
      {props.children}
    </DialogContext.Provider>
  )
}

export type GlassDialogTriggerProps = TriggerProps

/** The button that opens the dialog: a GlassButton, with its props (`as` makes it an element or a component of your own). */
export function GlassDialogTrigger(props: GlassDialogTriggerProps): JSX.Element {
  const dialog = useDialog()
  return (
    <Trigger
      given={props}
      marks={{ 'aria-haspopup': 'dialog', 'aria-expanded': dialog.open(), 'aria-controls': dialog.id() }}
      press={() => {
        dialog.change(!dialog.open(), { reason: 'trigger', returnValue: '' })
      }}
      take={(element) => {
        dialog.trigger.element = element
      }}
    />
  )
}

/** An icon over the title, at its leading edge, as a Mac shows the app's icon in an alert. */
export function GlassDialogIcon(props: ComponentProps<'div'>): JSX.Element {
  return <div aria-hidden="true" data-glass-dialog-icon="" {...props} />
}

/** Names the dialog (an `h2`): what happened, in two lines at most. */
export function GlassDialogTitle(props: ComponentProps<'h2'>): JSX.Element {
  return <h2 data-glass-dialog-title="" {...props} />
}

/** Says what the title cannot (a `p`): short, in whole sentences, and only when it adds something. */
export function GlassDialogDescription(props: ComponentProps<'p'>): JSX.Element {
  return <p data-glass-dialog-description="" {...props} />
}

export type GlassDialogFooterProps = {
  /** `true` stacks the answers always, `false` keeps them in a row. Default: stacked from three. */
  stack?: boolean | undefined
} & ComponentProps<'div'>

/**
 * The answers, at the end of the pane, no more than three. Write them in the order of a row: Cancel first, the main
 * action last. One or two sit side by side, one width each, the main one trailing; two that do not fit, or three, stack,
 * the main one on top and Cancel at the bottom.
 */
export function GlassDialogFooter(props: GlassDialogFooterProps): JSX.Element {
  const [local, rest] = splitProps(props, ['stack'])
  return (
    <div
      data-glass-dialog-footer=""
      data-stack={local.stack === undefined ? undefined : String(local.stack)}
      {...rest}
    />
  )
}

export type GlassDialogCloseProps = {
  /**
   * `quiet`: a soft button in the pane's own tone (Cancel, and every other answer). `solid`: the main action, in
   * Apple's blue. `destructive`: Apple's red, for an answer that destroys something the visitor did not set out to
   * destroy ("Don't Save").
   */
  variant?: 'quiet' | 'solid' | 'destructive' | undefined
  /** Runs when it is pressed; one that returns a Promise keeps the dialog open until it settles (the button is `data-pending`). */
  action?: ((event: MouseEvent) => unknown) | undefined
  /** What the dialog's `onOpenChange` reports as the answer. */
  value?: string | undefined
} & Omit<ComponentProps<'button'>, 'value'>

/**
 * A button that closes the dialog; `onClick` runs first (`preventDefault()` keeps it open). Its `value` is
 * reported as the `returnValue` of `onOpenChange`. With `type="submit"` inside a `<form method="dialog">` it submits
 * the form instead, and the form closes the dialog once it is valid.
 */
export function GlassDialogClose(props: GlassDialogCloseProps): JSX.Element {
  const [local, rest] = splitProps(mergeProps({ variant: 'quiet', type: 'button' } as const, props), [
    'variant',
    'action',
    'value',
    'onClick',
  ])
  const dialog = useDialog()
  const [pending, setPending] = createSignal(false)
  const answer = (): void => {
    dialog.dismiss({ reason: 'close', returnValue: local.value ?? '' })
  }
  const run = async (result: Promise<unknown>): Promise<void> => {
    setPending(true)
    try {
      await result
      answer()
    } catch {
      // The action failed: the dialog stays open for another try.
    } finally {
      setPending(false)
    }
  }
  return (
    <button
      data-glass-dialog-close=""
      data-glass-dialog-hold=""
      data-variant={local.variant}
      data-pending={pending() ? '' : undefined}
      {...{ 'attr:value': local.value }}
      {...rest}
      onClick={(event) => {
        hear(local.onClick, event)
        if (event.defaultPrevented || rest.type === 'submit') return
        const result = local.action?.(event)
        if (result instanceof Promise) void run(result)
        else answer()
      }}
    />
  )
}

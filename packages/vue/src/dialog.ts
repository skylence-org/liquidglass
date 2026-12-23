import { computed, defineComponent, h, mergeProps, onDeactivated, provide, shallowRef, useId } from 'vue'

import { GlassButton } from './button.ts'
import { DIALOG, useDialog, type GlassDialogChange } from './dialog-context.ts'
import { optional, withDefault, type PropsOf } from './props.ts'
import { triggerOf } from './trigger.ts'

export type { GlassDialogChange, GlassDialogReason } from './dialog-context.ts'

/**
 * A dialog made of glass, after Liquid Glass UI's GlassDialog: a pane of card glass frosted further that rises in the
 * middle of the page over a dim, laid out as the Alerts page of Apple's Human Interface Guidelines. A real
 * `<dialog>`: the browser gives the top layer, the inert page and the focus trap, and the core adds the held scroll,
 * Escape, Command-Period and the press outside (createDialog). Open it with the trigger, `open` (`v-model:open`) or
 * `defaultOpen`.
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
export const GlassDialog = defineComponent({
  name: 'GlassDialog',
  inheritAttrs: false,
  props: {
    /** Whether it is open, for a dialog its owner keeps (`v-model:open`, or with `openChange`). */
    open: optional<boolean>(Boolean),
    /** Whether it starts open, for one of its own. */
    defaultOpen: Boolean,
    /**
     * `true` (the default): over the page, in the top layer, the page inert and held still. `false`: beside the page,
     * nothing dimmed. `'trap-focus'`: the page stays live, Tab stays inside, the page is dimmed (pair it with `inline`).
     */
    modal: withDefault<boolean | 'trap-focus'>([Boolean, String], true),
    /**
     * An alert dialog, for a question that must be answered ("Delete this board?"): always modal, a press outside does
     * not close it, the pane is narrower, and focus starts on its first Close part, the least destructive answer.
     */
    alert: Boolean,
  },
  emits: {
    'update:open': (_open: boolean) => true,
    /** It wants to open or close: the trigger, Escape or Command-Period, a press outside, a close part, a form. */
    openChange: (_open: boolean, _details: GlassDialogChange) => true,
  },
  setup(props, { emit, slots }) {
    const own = shallowRef(props.defaultOpen)
    let answer = ''
    const change = (next: boolean, details: GlassDialogChange): void => {
      answer = details.returnValue
      if (props.open === undefined) own.value = next
      emit('update:open', next)
      emit('openChange', next, details)
    }
    // Its page has been put away (`KeepAlive`): one its owner says is open is shown again when the page is back, one of its own is shut.
    onDeactivated(() => {
      if (props.open === undefined && own.value) change(false, { reason: 'hidden', returnValue: '' })
    })
    const made = useId()
    const named = shallowRef<string | undefined>()
    provide(DIALOG, {
      open: computed(() => props.open ?? own.value),
      alert: computed(() => props.alert),
      modal: computed(() => (props.alert ? true : props.modal)),
      id: computed(() => named.value ?? made),
      named,
      trigger: shallowRef(null),
      answer: () => answer,
      change,
      dismiss: (dismissal) => {
        const controlled = props.open !== undefined
        change(false, dismissal)
        return controlled ? false : undefined
      },
    })
    return () => slots['default']?.()
  },
})

export type GlassDialogProps = PropsOf<typeof GlassDialog>

/** The button that opens the dialog: a GlassButton, with its props and slots (`asChild` puts it on the one element in the slot instead). */
export const GlassDialogTrigger = defineComponent({
  name: 'GlassDialogTrigger',
  inheritAttrs: false,
  props: {
    /** Put the trigger on the single child element (your own button) instead of a GlassButton. */
    asChild: Boolean,
  },
  setup(props, { attrs, slots }) {
    const dialog = useDialog()
    const click = (event: MouseEvent): void => {
      if (!event.defaultPrevented) dialog.change(!dialog.open.value, { reason: 'trigger', returnValue: '' })
    }
    return () =>
      triggerOf(GlassButton, {
        asChild: props.asChild,
        attrs,
        slots,
        marks: { 'aria-haspopup': 'dialog', 'aria-expanded': dialog.open.value, 'aria-controls': dialog.id.value },
        click,
        trigger: dialog.trigger,
      })
  },
})

export type GlassDialogTriggerProps = PropsOf<typeof GlassDialogTrigger>

/** An icon over the title, at its leading edge, as a Mac shows the app's icon in an alert. */
export const GlassDialogIcon = defineComponent({
  name: 'GlassDialogIcon',
  setup(_props, { slots }) {
    return () => h('div', { 'aria-hidden': 'true', 'data-glass-dialog-icon': '' }, slots['default']?.())
  },
})

/** Names the dialog (an `h2`): what happened, in two lines at most. */
export const GlassDialogTitle = defineComponent({
  name: 'GlassDialogTitle',
  setup(_props, { slots }) {
    return () => h('h2', { 'data-glass-dialog-title': '' }, slots['default']?.())
  },
})

/** Says what the title cannot (a `p`): short, in whole sentences, and only when it adds something. */
export const GlassDialogDescription = defineComponent({
  name: 'GlassDialogDescription',
  setup(_props, { slots }) {
    return () => h('p', { 'data-glass-dialog-description': '' }, slots['default']?.())
  },
})

/**
 * The answers, at the end of the pane, no more than three. Write them in the order of a row: Cancel first, the main
 * action last. One or two sit side by side, one width each, the main one trailing; two that do not fit, or three, stack,
 * the main one on top and Cancel at the bottom.
 */
export const GlassDialogFooter = defineComponent({
  name: 'GlassDialogFooter',
  props: {
    /** `true` stacks the answers always, `false` keeps them in a row. Default: stacked from three. */
    stack: optional<boolean>(Boolean),
  },
  setup(props, { slots }) {
    return () =>
      h(
        'div',
        {
          'data-glass-dialog-footer': '',
          'data-stack': props.stack === undefined ? undefined : String(props.stack),
        },
        slots['default']?.(),
      )
  },
})

export type GlassDialogFooterProps = PropsOf<typeof GlassDialogFooter>

/**
 * A button that closes the dialog; its own `click` listeners run first (`preventDefault()` keeps it open). Its
 * `value` is reported as the `returnValue` of `openChange`. With `type="submit"` inside a `<form method="dialog">`
 * it submits the form instead, and the form closes the dialog once it is valid.
 */
export const GlassDialogClose = defineComponent({
  name: 'GlassDialogClose',
  inheritAttrs: false,
  props: {
    /**
     * `quiet`: a soft button in the pane's own tone (Cancel, and every other answer). `solid`: the main action, in
     * Apple's blue. `destructive`: Apple's red, for an answer that destroys something the visitor did not set out to
     * destroy ("Don't Save").
     */
    variant: withDefault<'quiet' | 'solid' | 'destructive'>(String, 'quiet'),
    /** Runs when it is pressed; one that returns a Promise keeps the dialog open until it settles (the button is `data-pending`). */
    action: optional<(event: MouseEvent) => unknown>(Function),
    /** What the dialog's `openChange` reports as the answer. */
    value: optional<string>(String),
    type: withDefault<'button' | 'submit' | 'reset'>(String, 'button'),
  },
  setup(props, { attrs, slots }) {
    const dialog = useDialog()
    const pending = shallowRef(false)
    const answer = (): void => {
      dialog.dismiss({ reason: 'close', returnValue: props.value ?? '' })
    }
    const run = async (result: Promise<unknown>): Promise<void> => {
      pending.value = true
      try {
        await result
        answer()
      } catch {
        // The action failed: the dialog stays open for another try.
      } finally {
        pending.value = false
      }
    }
    const click = (event: MouseEvent): void => {
      if (event.defaultPrevented || props.type === 'submit') return
      const result = props.action?.(event)
      if (result instanceof Promise) void run(result)
      else answer()
    }
    return () =>
      h(
        'button',
        mergeProps(
          {
            'data-glass-dialog-close': '',
            'data-glass-dialog-hold': '',
            'data-variant': props.variant,
            'data-pending': pending.value ? '' : undefined,
            type: props.type,
            value: props.value,
          },
          attrs,
          { onClick: click },
        ),
        slots['default']?.(),
      )
  },
})

export type GlassDialogCloseProps = PropsOf<typeof GlassDialogClose>

import { createPopover } from '@skylence-ai/liquidglass'
import { defineComponent, h, inject, mergeProps, provide, shallowRef, type InjectionKey } from 'vue'

import { GlassButton } from './button.ts'
import { contentProps, lookOf, popupEmits, popupProps, usePane, usePopup, type Popup } from './popup.ts'
import { optional, withDefault, type PropsOf } from './props.ts'
import { triggerOf } from './trigger.ts'

export type { PopupChange as GlassPopoverChange, PopupReason as GlassPopoverReason } from './popup.ts'

const POPOVER: InjectionKey<Popup> = Symbol('GlassPopover')

function usePopover(): Popup {
  const popover = inject(POPOVER, null)
  if (popover === null) throw new Error('A GlassPopover part must be inside a GlassPopover.')
  return popover
}

/**
 * A small surface of glass that opens against its button, after Liquid Glass UI's GlassPopover: a `popover` element in
 * the top layer, placed against the trigger and flipped when there is no room, over the live page. Open it with the
 * trigger, `open` (`v-model:open`) or `defaultOpen`.
 *
 *     <GlassPopover>
 *       <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
 *       <GlassPopoverContent>
 *         <GlassPopoverTitle>Remind me</GlassPopoverTitle>
 *         <GlassPopoverClose>In an hour</GlassPopoverClose>
 *       </GlassPopoverContent>
 *     </GlassPopover>
 */
export const GlassPopover = defineComponent({
  name: 'GlassPopover',
  inheritAttrs: false,
  props: popupProps,
  emits: popupEmits,
  setup(props, { emit, slots }) {
    provide(
      POPOVER,
      usePopup(props, (open, details) => {
        emit('update:open', open)
        emit('openChange', open, details)
      }),
    )
    return () => slots['default']?.()
  },
})

export type GlassPopoverProps = PropsOf<typeof GlassPopover>

/** The button the popover lies against: a GlassButton, with its props and slots (`asChild` puts it on the one element in the slot instead). */
export const GlassPopoverTrigger = defineComponent({
  name: 'GlassPopoverTrigger',
  inheritAttrs: false,
  props: {
    /** Put the trigger on the single child element (your own button) instead of a GlassButton. */
    asChild: Boolean,
  },
  setup(props, { attrs, slots }) {
    const popover = usePopover()
    return () =>
      triggerOf(GlassButton, {
        asChild: props.asChild,
        attrs,
        slots,
        marks: { 'aria-haspopup': 'dialog', 'aria-expanded': popover.open.value, 'aria-controls': popover.id },
        trigger: popover.trigger,
      })
  },
})

export type GlassPopoverTriggerProps = PropsOf<typeof GlassPopoverTrigger>

/**
 * The popover itself: placed against its trigger, 18rem wide (a class or a style for another), never a scroll box
 * itself (the glass is drawn a little past its edge): long content scrolls in an element of its own inside. It is
 * rendered shut and shown by the browser (the top layer) when the popover opens.
 */
export const GlassPopoverContent = defineComponent({
  name: 'GlassPopoverContent',
  props: {
    ...contentProps,
    /** Lies over the trigger instead of beside it: `edge` or `center`. */
    over: optional<'edge' | 'center'>(String),
    /** Which way it comes into place: up from below (`bottom`, the default) or down from above (`top`). */
    from: optional<'top' | 'bottom'>(String),
  },
  setup(props, { slots }) {
    const popover = usePopover()
    const element = shallowRef<HTMLDivElement | null>(null)
    usePane(
      element,
      popover,
      () => ({ ...lookOf(props), over: props.over, from: props.from }),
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
    return () =>
      h(
        'div',
        {
          id: popover.id,
          popover: 'manual',
          'data-glass-popup': 'popover',
          'data-glass-card': '',
          'data-glass-tempo': popover.tempo.value,
          role: 'dialog',
          tabindex: -1,
          ref: element,
        },
        slots['default']?.(),
      )
  },
})

export type GlassPopoverContentProps = PropsOf<typeof GlassPopoverContent>

/** Names the popover (an `h2`). */
export const GlassPopoverTitle = defineComponent({
  name: 'GlassPopoverTitle',
  setup(_props, { slots }) {
    return () => h('h2', { 'data-glass-popover-title': '' }, slots['default']?.())
  },
})

/** Says what the popover is for (a `p`). */
export const GlassPopoverDescription = defineComponent({
  name: 'GlassPopoverDescription',
  setup(_props, { slots }) {
    return () => h('p', { 'data-glass-popover-description': '' }, slots['default']?.())
  },
})

/** A button that closes the popover; its own `click` listeners run first (`preventDefault()` keeps it open). */
export const GlassPopoverClose = defineComponent({
  name: 'GlassPopoverClose',
  inheritAttrs: false,
  props: {
    /** `quiet`: a soft button in the popover's own tone. `solid`: the main action. */
    variant: withDefault<'quiet' | 'solid'>(String, 'quiet'),
  },
  setup(props, { attrs, slots }) {
    const popover = usePopover()
    const click = (event: MouseEvent): void => {
      if (!event.defaultPrevented) popover.dismiss({ reason: 'close' })
    }
    // (Held: the core leaves this part to its owner.)
    return () =>
      h(
        'button',
        mergeProps(
          {
            'data-glass-popover-close': '',
            'data-glass-popover-hold': '',
            'data-variant': props.variant,
            type: 'button',
          },
          attrs,
          { onClick: click },
        ),
        slots['default']?.(),
      )
  },
})

export type GlassPopoverCloseProps = PropsOf<typeof GlassPopoverClose>

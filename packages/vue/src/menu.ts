import { createDropdownMenu, createMenu } from '@skylence-ai/liquidglass'
import { computed, defineComponent, h, provide, shallowRef } from 'vue'

import { GlassButton } from './button.ts'
import { MENU, useMenu, type Menu } from './menu-context.ts'
import { contentProps, lookOf, popupEmits, popupProps, usePane, usePopup } from './popup.ts'
import { optional, type PropsOf } from './props.ts'
import { triggerOf } from './trigger.ts'

export type { PopupChange as GlassMenuChange, PopupReason as GlassMenuReason } from './popup.ts'

/**
 * A menu of glass that opens against its button, after Liquid Glass UI's GlassMenu: a `popover` element in the top
 * layer, its items taking focus one at a time (the arrows, Home, End, typing a word). Open it with the trigger, `open`
 * (`v-model:open`) or `defaultOpen`.
 *
 *     <GlassMenu>
 *       <GlassMenuTrigger>Edit</GlassMenuTrigger>
 *       <GlassMenuContent>
 *         <GlassMenuItem @select="copy">Copy</GlassMenuItem>
 *         <GlassMenuSeparator />
 *         <GlassMenuItem destructive>Delete</GlassMenuItem>
 *       </GlassMenuContent>
 *     </GlassMenu>
 */
export const GlassMenu = defineComponent({
  name: 'GlassMenu',
  inheritAttrs: false,
  props: {
    ...popupProps,
    /** The menu lies over its button instead of beside it: `edge` from its edge, `center` round its middle. */
    over: optional<'edge' | 'center'>(String),
    /** Which way a dropdown menu with `over` comes into place: down from above (`top`, the default) or up from below (`bottom`). */
    from: optional<'top' | 'bottom'>(String),
  },
  emits: popupEmits,
  setup(props, { emit, slots }) {
    const popup = usePopup(props, (open, details) => {
      emit('update:open', open)
      emit('openChange', open, details)
    })
    const menu: Menu = { ...popup, focus: 'content', over: computed(() => props.over), from: () => props.from }
    provide(MENU, menu)
    return () => slots['default']?.()
  },
})

export type GlassMenuProps = PropsOf<typeof GlassMenu>

/**
 * The button the menu lies against: a GlassButton, with its props and slots (`asChild` puts it on the one element in
 * the slot instead). The arrow keys open it on an item.
 */
export const GlassMenuTrigger = defineComponent({
  name: 'GlassMenuTrigger',
  inheritAttrs: false,
  props: {
    /** Put the trigger on the single child element (your own button) instead of a GlassButton. */
    asChild: Boolean,
  },
  setup(props, { attrs, slots }) {
    const menu = useMenu()
    return () =>
      triggerOf(GlassButton, {
        asChild: props.asChild,
        attrs,
        slots,
        marks: { 'aria-haspopup': 'menu', 'aria-expanded': menu.open.value, 'aria-controls': menu.id },
        trigger: menu.trigger,
      })
  },
})

export type GlassMenuTriggerProps = PropsOf<typeof GlassMenuTrigger>

/** The surface both menus share; the dropdown menu is the same one under another kind, centred on its button and 12 px clear of it. */
const surface = (name: string, dropdown: boolean) =>
  defineComponent({
    name,
    props: {
      ...contentProps,
      /** An arrow at the last item goes round to the first (default true). */
      loop: optional<boolean>(Boolean),
    },
    setup(props, { slots }) {
      const menu = useMenu()
      const element = shallowRef<HTMLDivElement | null>(null)
      const place = (): { align?: 'center'; sideOffset?: number } =>
        dropdown ? { align: 'center', sideOffset: menu.over.value === undefined ? 12 : 0 } : {}
      usePane(
        element,
        menu,
        () => {
          const look = lookOf(props)
          const { align, sideOffset } = place()
          return {
            ...look,
            align: look.align ?? align,
            sideOffset: look.sideOffset ?? sideOffset,
            over: menu.over.value,
            from: menu.from(),
            loop: props.loop,
          }
        },
        (node, options, trigger) => {
          const pane = (dropdown ? createDropdownMenu : createMenu)(node, {
            ...options,
            trigger,
            // The trigger's press is the owner's to answer: the core only asks, and it is remembered where focus goes.
            onToggle: (next, focus) => {
              menu.focus = focus
              menu.change(next, { reason: 'trigger' })
              return false
            },
            onDismiss: ({ reason }) => menu.dismiss({ reason }),
          })
          return {
            show: () => {
              pane.show(menu.focus)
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
            id: menu.id,
            popover: 'manual',
            'data-glass-popup': dropdown ? 'dropdown-menu' : 'menu',
            'data-glass-menu': '',
            'data-glass-card': '',
            'data-glass-tempo': menu.tempo.value,
            tabindex: -1,
            ref: element,
          },
          slots['default']?.(),
        )
    },
  })

/**
 * The menu itself: a list of items placed against its trigger, 11rem wide at least, never a scroll box itself (the glass
 * is drawn a little past its edge). It is rendered shut and shown by the browser (the top layer) when the menu opens.
 */
export const GlassMenuContent = surface('GlassMenuContent', false)

export type GlassMenuContentProps = PropsOf<typeof GlassMenuContent>

/**
 * The dropdown menu's list, centred on its button and 12 px clear of it (`over` on the GlassDropdownMenu lies it over
 * the button instead). Its children are GlassDropdownMenuItem and GlassDropdownMenuSeparator.
 */
export const GlassDropdownMenuContent = surface('GlassDropdownMenuContent', true)

export type GlassDropdownMenuContentProps = PropsOf<typeof GlassDropdownMenuContent>

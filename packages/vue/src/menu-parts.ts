import { defineComponent, h } from 'vue'

import { useMenu } from './menu-context.ts'

/** A part of a menu that is an element with its mark, its content in it. */
const part = (name: string, tag: 'div' | 'span', mark: `data-glass-menu-${string}`) =>
  defineComponent({
    name,
    setup(_props, { slots }) {
      return () => h(tag, { [mark]: '' }, slots['default']?.())
    },
  })

/** Items that belong together, named by a GlassMenuLabel inside. */
export const GlassMenuGroup = part('GlassMenuGroup', 'div', 'data-glass-menu-group')
/** Names the items after it. */
export const GlassMenuLabel = part('GlassMenuLabel', 'div', 'data-glass-menu-label')
/** A line between items. */
export const GlassMenuSeparator = part('GlassMenuSeparator', 'div', 'data-glass-menu-separator')
/** The keys of an item, at its end (`⌘C`). */
export const GlassMenuShortcut = part('GlassMenuShortcut', 'span', 'data-glass-menu-shortcut')
/** A submenu: a GlassMenuSubTrigger and a GlassMenuSubContent, inside a menu's content. */
export const GlassMenuSub = part('GlassMenuSub', 'div', 'data-glass-menu-sub')

/** The row that opens a submenu: the pointer resting on it, or ArrowRight (ArrowLeft in right to left text). */
export const GlassMenuSubTrigger = defineComponent({
  name: 'GlassMenuSubTrigger',
  props: { disabled: Boolean },
  setup(props, { slots }) {
    return () =>
      h(
        'button',
        {
          'data-glass-menu-sub-trigger': '',
          'data-disabled': props.disabled ? '' : undefined,
          'aria-disabled': props.disabled ? true : undefined,
          type: 'button',
        },
        slots['default']?.(),
      )
  },
})

/** The submenu: a card of the same glass beside its row. The core makes it a popup when its row opens it. */
export const GlassMenuSubContent = defineComponent({
  name: 'GlassMenuSubContent',
  setup(_props, { slots }) {
    const { tempo } = useMenu()
    return () =>
      h(
        'div',
        { 'data-glass-menu-sub-content': '', 'data-glass-menu': '', 'data-glass-tempo': tempo.value, tabindex: -1 },
        slots['default']?.(),
      )
  },
})

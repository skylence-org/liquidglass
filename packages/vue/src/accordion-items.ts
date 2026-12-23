import { computed, defineComponent, h, inject, mergeProps, provide, useId } from 'vue'

import { ITEM, ROOT } from './accordion-context.ts'
import { optional, type PropsOf } from './props.ts'

/** The pills, one under the other, each as wide as its own label. (The tiles need no list.) */
export const GlassAccordionList = defineComponent({
  name: 'GlassAccordionList',
  setup(_props, { slots }) {
    return () => h('div', { role: 'list', 'data-glass-accordion-list': '' }, slots['default']?.())
  },
})

export type GlassAccordionListProps = PropsOf<typeof GlassAccordionList>

/** One item: a trigger and the content it opens. */
export const GlassAccordionItem = defineComponent({
  name: 'GlassAccordionItem',
  props: {
    /** Names the item in the accordion's `value`. Without one it gets an id of its own, so the steps still reach it. */
    value: optional<string>(String),
    /** Its trigger cannot be pressed and the keys skip it. */
    disabled: Boolean,
  },
  setup(props, { slots }) {
    const accordion = inject(ROOT, null)
    const id = useId()
    const name = computed(() => props.value ?? id)
    const open = computed(() => accordion?.value.value.includes(name.value) === true)
    provide(ITEM, { open, disabled: computed(() => props.disabled), trigger: `${id}-trigger`, panel: `${id}-panel` })
    return () => {
      const pills = accordion?.variant.value !== 'tiles'
      const content = slots['default']?.()
      return h(
        'div',
        {
          role: pills ? 'listitem' : undefined,
          'data-glass-accordion-item': '',
          'data-value': name.value,
          'data-open': open.value ? '' : undefined,
          'data-closed': open.value ? undefined : '',
          'data-disabled': props.disabled ? '' : undefined,
        },
        // What a pill shows is cut to its shape while it grows. (Not the pill itself: its glass reaches past its edge.)
        pills ? [h('div', { 'data-glass-accordion-clip': '' }, content)] : content,
      )
    }
  },
})

export type GlassAccordionItemProps = PropsOf<typeof GlassAccordionItem>

const ICON = {
  'aria-hidden': 'true',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
} as const

const plus = (): ReturnType<typeof h> =>
  h('svg', { ...ICON, 'stroke-width': '1.5', 'data-glass-accordion-icon': '' }, [
    h('circle', { cx: '12', cy: '12', r: '10' }),
    h('path', { d: 'M8 12h8M12 8v8' }),
  ])
const arrow = (): ReturnType<typeof h> =>
  h('svg', { ...ICON, 'stroke-width': '2', 'data-glass-accordion-chevron': '' }, [h('path', { d: 'm6 9 6 6 6-6' })])

/**
 * The label: a button in a heading (an `h3`) that opens its item. A pill's carries a plus, and goes
 * while its card is open; a tile's carries an arrow that turns over, and closes the tile too.
 * Attributes and listeners go to the button.
 */
export const GlassAccordionTrigger = defineComponent({
  name: 'GlassAccordionTrigger',
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    const accordion = inject(ROOT, null)
    const item = inject(ITEM, null)
    return () => {
      const tiles = accordion?.variant.value === 'tiles'
      const label = slots['default']?.() ?? []
      return h('h3', { 'data-glass-accordion-heading': '' }, [
        h(
          'button',
          mergeProps(
            {
              type: 'button',
              id: item?.trigger,
              'aria-controls': item?.panel,
              'aria-expanded': item?.open.value === true,
              disabled: item?.disabled.value === true,
              'data-glass-accordion-trigger': '',
            },
            attrs,
          ),
          tiles ? [...label, arrow()] : [plus(), ...label],
        ),
      ])
    }
  },
})

export type GlassAccordionTriggerProps = PropsOf<typeof GlassAccordionTrigger>

/** The content. It is out of the page (and the tab order) while closed. A card takes focus as it opens. */
export const GlassAccordionContent = defineComponent({
  name: 'GlassAccordionContent',
  setup(_props, { slots }) {
    const accordion = inject(ROOT, null)
    const item = inject(ITEM, null)
    return () => {
      const open = item?.open.value === true
      return h(
        'div',
        {
          id: item?.panel,
          role: 'region',
          'aria-labelledby': item?.trigger,
          tabindex: accordion?.variant.value === 'tiles' ? undefined : -1,
          'data-glass-accordion-panel': '',
          'data-open': open ? '' : undefined,
          'data-closed': open ? undefined : '',
        },
        [h('div', { 'data-glass-accordion-content': '' }, slots['default']?.())],
      )
    }
  },
})

export type GlassAccordionContentProps = PropsOf<typeof GlassAccordionContent>

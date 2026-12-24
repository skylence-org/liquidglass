import { createTabBar, type GlassTabBarOptions } from '@skylence-ai/liquidglass'
import {
  computed,
  defineComponent,
  h,
  inject,
  mergeProps,
  provide,
  shallowRef,
  useId,
  watch,
  type InjectionKey,
  type Ref,
  type SlotsType,
} from 'vue'

import { useMade } from './made.ts'
import { carries, glassProps, optional, type PropsOf } from './props.ts'
import { firstOf, panelId, tabId } from './tab-list.ts'
import { pictureOf } from './use-glass.ts'

/** One tab of a GlassTabBar. */
export type GlassTabBarItem = {
  /** The tab's value: what `value` and `valueChange` carry, and what a GlassTabBarPanel is for. */
  value: string
  /** The label under the icon (the `label` slot, given the item, writes another). */
  label: string
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
}

type Shared = { id: Readonly<Ref<string>>; value: Readonly<Ref<string | null>> }
const KEY: InjectionKey<Shared> = Symbol('GlassTabBar')

/**
 * A tab bar of glass, after Liquid Glass UI's GlassTabBar: icons over labels in one bar. A press lifts the chosen
 * tab's pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, while the
 * bar swells and stretches after a pointer that leaves it. It is a tab list (the WAI-ARIA tabs pattern: one tab stop,
 * arrows, Home and End, panels the tabs control), controlled (`value` with `valueChange`, or `v-model:value`) or not
 * (`defaultValue`). The `icon` slot, given the `item`, is a tab's icon, shown at 28 px. Before the glass draws, and
 * where it cannot, `glass.css` draws the bar (`data-glass-tab-bar`) and the pill moves to the chosen tab. Attributes
 * and listeners go to the bar; `--glass-tab-bar-accent` is the chosen tab's colour. Put the panels, GlassTabBarPanel,
 * in the default slot: they come before the bar in the page.
 */
export const GlassTabBar = defineComponent({
  name: 'GlassTabBar',
  inheritAttrs: false,
  props: {
    /** The bar's id; the tabs' and the panels' ids start with it. */
    id: optional<string>(String),
    /** The tabs, in order. */
    items: { type: optional<readonly GlassTabBarItem[]>(Array).type, required: true },
    /** The selected tab's value, for a bar the page owns (`v-model:value`, or with `valueChange`); null for none. */
    value: optional<string | null>([String, null]),
    /** The first selected tab's value, for a bar of its own. Default the first tab that is not disabled. */
    defaultValue: optional<string | null>([String, null]),
    /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
    activation: optional<GlassTabBarOptions['activation']>(String),
    /** A hidden input of this name submits the value with the form around the bar. */
    name: optional<string>(String),
    /**
     * What lies behind the bar: an image, a canvas or an ImageData, a ref to it, or a CSS selector for the DOM behind it
     * (as `GlassButton` takes it). Left out: the bar is drawn by `glass.css`, and its pill moves without the lens.
     */
    backdrop: glassProps.backdrop,
    /** How much of the glass's own colour covers what is behind the bar, 0 to 1. Default 0.6. */
    tint: glassProps.tint,
    /** The backdrop changes by itself: the bar reads it again on every frame. */
    live: glassProps.live,
    /** The highest tier to use: `webgl2` (the default) or `css`. */
    tier: optional<GlassTabBarOptions['tier']>(String),
  },
  emits: { 'update:value': carries<string>(), valueChange: carries<string>() },
  // Vue's way to type the slots.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  slots: Object as SlotsType<{ default: void; icon: { item: GlassTabBarItem }; label: { item: GlassTabBarItem } }>,
  setup(props, { attrs, emit, slots }) {
    const bar = shallowRef<HTMLDivElement | null>(null)
    const own = useId()
    const id = computed(() => props.id ?? own)
    const inner = shallowRef(props.defaultValue === undefined ? firstOf(props.items) : props.defaultValue)
    const selected = computed(() => (props.value === undefined ? inner.value : props.value))
    provide(KEY, { id, value: selected })
    // Vue renders the marks too, so the bar reports a choice and the new value comes back as `selected`.
    const made = useMade(
      bar,
      () => ({
        activation: props.activation,
        name: props.name,
        backdrop: pictureOf(props.backdrop),
        tint: props.tint,
        live: props.live,
        tier: props.tier,
      }),
      (node, options) =>
        createTabBar(node, {
          ...options,
          value: selected.value,
          controlled: true,
          onValueChange: (next) => {
            if (props.value === undefined) inner.value = next
            emit('update:value', next)
            emit('valueChange', next)
          },
        }),
    )
    watch(
      selected,
      (value) => {
        made.value?.select(value)
      },
      { flush: 'post' },
    )
    const tab = (item: GlassTabBarItem, stop: string | null, panels: boolean): ReturnType<typeof h> =>
      h(
        'button',
        {
          key: item.value,
          type: 'button',
          role: 'tab',
          id: tabId(id.value, item.value),
          'data-value': item.value,
          'aria-selected': item.value === selected.value,
          'aria-controls': panels ? panelId(id.value, item.value) : undefined,
          tabindex: item.value === stop ? 0 : -1,
          disabled: item.disabled,
        },
        [
          h('span', { 'data-glass-icon': '', 'aria-hidden': 'true' }, slots.icon?.({ item })),
          h('span', { 'data-glass-label': '' }, slots.label?.({ item }) ?? item.label),
        ],
      )
    return () => {
      const panels = slots.default?.()
      // The one tab stop: the selected tab, else (none is) the first that can be reached.
      const stop = props.items.some((o) => o.value === selected.value) ? selected.value : firstOf(props.items)
      return [
        panels,
        h(
          'div',
          mergeProps(attrs, {
            id: props.id,
            role: 'tablist',
            'aria-orientation': 'horizontal',
            'data-glass': '',
            'data-glass-tab-bar': '',
            ref: bar,
          }),
          props.items.map((item) => tab(item, stop, panels !== undefined)),
        ),
      ]
    }
  },
})

export type GlassTabBarProps = PropsOf<typeof GlassTabBar>

/** The panel of the tab of this `value`: shown while that tab is selected, and kept, with its state, while another is. Put it inside GlassTabBar. */
export const GlassTabBarPanel = defineComponent({
  name: 'GlassTabBarPanel',
  inheritAttrs: false,
  props: {
    /** The value of the tab that controls this panel. */
    value: { type: String, required: true },
  },
  setup(props, { attrs, slots }) {
    const shared = inject(KEY, null)
    if (shared === null) throw new Error('GlassTabBarPanel goes inside a GlassTabBar')
    return () =>
      h(
        'div',
        mergeProps({ tabindex: 0 }, attrs, {
          role: 'tabpanel',
          id: panelId(shared.id.value, props.value),
          'aria-labelledby': tabId(shared.id.value, props.value),
          hidden: shared.value.value !== props.value,
        }),
        slots['default']?.(),
      )
  },
})

export type GlassTabBarPanelProps = PropsOf<typeof GlassTabBarPanel>

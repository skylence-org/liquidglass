import { createTabs, type GlassTabsOptions } from '@skylence-ai/liquidglass'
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
import { carries, optional, withDefault, type PropsOf } from './props.ts'

/** One tab of a GlassTabs. */
export type GlassTabOption = {
  /** The tab's value: what `value` and `valueChange` carry, and what a GlassTabPanel is for. */
  value: string
  /** The label (the `label` slot, given the option, writes another). */
  label?: string | undefined
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
  /** The tab's accessible name when its label is only an icon. */
  'aria-label'?: string | undefined
}

type Shared = { id: Readonly<Ref<string>>; value: Readonly<Ref<string | null>> }
const KEY: InjectionKey<Shared> = Symbol('GlassTabs')

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')
const tabId = (id: string, value: string): string => `${id}-tab-${slug(value)}`
const panelId = (id: string, value: string): string => `${id}-panel-${slug(value)}`

/**
 * Tabs made of glass, after Liquid Glass UI's GlassTabs: a tab list (the WAI-ARIA tabs pattern: one
 * tab stop, arrows, Home and End, panels the tabs control) whose selection is a pill the glass
 * slides to the chosen tab as a lens, once it can (WebGL2); before that, and where it cannot,
 * `glass.css` draws the track and the pill (`data-glass-tabs`). Use it controlled (`value` with
 * `valueChange`, or `v-model:value`) or not (`defaultValue`). The `icon` and `label` slots,
 * given the `option`, are a tab's icon and its label. Attributes and listeners go to the tab list.
 * Put the panels, GlassTabPanel, in the default slot.
 */
export const GlassTabs = defineComponent({
  name: 'GlassTabs',
  inheritAttrs: false,
  props: {
    /** The tab list's id; the tabs' and the panels' ids start with it. */
    id: optional<string>(String),
    /** The tabs, in order. */
    options: { type: optional<readonly GlassTabOption[]>(Array).type, required: true },
    /** The selected tab's value, for tabs the page owns (`v-model:value`, or with `valueChange`); null for none. */
    value: optional<string | null>([String, null]),
    /** The first selected tab's value, for tabs of their own. Default the first tab that is not disabled. */
    defaultValue: optional<string | null>([String, null]),
    /** `horizontal`: left and right arrows; `vertical`: up and down. Left out: as the tabs lie on the page. */
    orientation: optional<GlassTabsOptions['orientation']>(String),
    /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
    activation: optional<GlassTabsOptions['activation']>(String),
    /** A hidden input of this name submits the value with the form around the tabs. */
    name: optional<string>(String),
    /** The track's size: `sm`, `md` (the default) or `lg`. */
    size: withDefault<NonNullable<GlassTabsOptions['size']>>(String, 'md'),
    /** The highest tier to use: `webgl2` (the default) or `css`. */
    tier: optional<GlassTabsOptions['tier']>(String),
  },
  emits: { 'update:value': carries<string>(), valueChange: carries<string>() },
  // Vue's way to type the slots.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  slots: Object as SlotsType<{ default: void; icon: { option: GlassTabOption }; label: { option: GlassTabOption } }>,
  setup(props, { attrs, emit, slots }) {
    const list = shallowRef<HTMLDivElement | null>(null)
    const own = useId()
    const id = computed(() => props.id ?? own)
    const first = (): string | null => props.options.find((o) => o.disabled !== true)?.value ?? null
    const inner = shallowRef(props.defaultValue === undefined ? first() : props.defaultValue)
    const selected = computed(() => (props.value === undefined ? inner.value : props.value))
    provide(KEY, { id, value: selected })
    // Vue renders the marks too, so the tabs report a choice and the new value comes back as `selected`.
    const made = useMade(
      list,
      () => ({
        orientation: props.orientation,
        activation: props.activation,
        name: props.name,
        size: props.size,
        tier: props.tier,
      }),
      (node, options) =>
        createTabs(node, {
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
    const tab = (option: GlassTabOption, stop: string | null, panels: boolean): ReturnType<typeof h> =>
      h(
        'button',
        {
          key: option.value,
          type: 'button',
          role: 'tab',
          id: tabId(id.value, option.value),
          'data-value': option.value,
          'aria-selected': option.value === selected.value,
          'aria-controls': panels ? panelId(id.value, option.value) : undefined,
          'aria-label': option['aria-label'],
          tabindex: option.value === stop ? 0 : -1,
          disabled: option.disabled,
        },
        [...(slots.icon?.({ option }) ?? []), ...(slots.label?.({ option }) ?? [option.label])],
      )
    return () => {
      const panels = slots.default?.()
      // The one tab stop: the selected tab, else (none is) the first that can be reached.
      const stop = props.options.some((o) => o.value === selected.value) ? selected.value : first()
      return [
        h(
          'div',
          mergeProps(attrs, {
            id: props.id,
            role: 'tablist',
            'aria-orientation': props.orientation,
            'data-glass-tabs': '',
            'data-glass-size': props.size,
            'data-orientation': props.orientation,
            ref: list,
          }),
          props.options.map((option) => tab(option, stop, panels !== undefined)),
        ),
        panels,
      ]
    }
  },
})

export type GlassTabsProps = PropsOf<typeof GlassTabs>

/** The panel of the tab of this `value`: shown while that tab is selected. Put it inside GlassTabs. */
export const GlassTabPanel = defineComponent({
  name: 'GlassTabPanel',
  inheritAttrs: false,
  props: {
    /** The value of the tab that controls this panel. */
    value: { type: String, required: true },
  },
  setup(props, { attrs, slots }) {
    const shared = inject(KEY, null)
    if (shared === null) throw new Error('GlassTabPanel goes inside a GlassTabs')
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

export type GlassTabPanelProps = PropsOf<typeof GlassTabPanel>

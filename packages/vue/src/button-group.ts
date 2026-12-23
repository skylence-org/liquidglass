import {
  createButtonGroup,
  type ButtonGroupOrientation,
  type ButtonGroupSelection,
  type GlassMaterial,
  type GlassTempo,
} from '@skylence-ai/liquidglass'
import {
  computed,
  defineComponent,
  Fragment,
  getCurrentInstance,
  h,
  inject,
  isVNode,
  nextTick,
  onMounted,
  onUpdated,
  provide,
  shallowRef,
  type InjectionKey,
  type Ref,
  type VNodeArrayChildren,
} from 'vue'

import { useMade } from './made.ts'
import { carries, glassProps, optional, sourceBackdrop, withDefault, type PropsOf } from './props.ts'
import { sourceOf } from './use-glass.ts'

export type GlassButtonGroupSize = 'sm' | 'md' | 'lg'

type Choice = { selection: ButtonGroupSelection; picked: readonly string[]; vertical: boolean }
/** What the items read. There is one wherever a group is around: the outermost group is the toolbar, the groups in it are its groups. */
const CHOICE: InjectionKey<Readonly<Ref<Choice>>> = Symbol('GlassButtonGroup')

/** Whether one of the nodes is a component of `type`, looking through the fragments `v-for` and `v-if` make. */
function holds(nodes: VNodeArrayChildren, type: unknown): boolean {
  return nodes.some((node) => {
    if (Array.isArray(node)) return holds(node, type)
    if (!isVNode(node)) return false
    if (node.type === Fragment && Array.isArray(node.children)) return holds(node.children, type)
    return node.type === type
  })
}

/**
 * Related buttons in one body of glass, after Liquid Glass UI's GlassButtonGroup: the items are plain
 * `<button>`s (`GlassButtonGroupItem`) in a body that is a button's glass, so pointing at any of them swells
 * the whole body and a press grows it. The group is a toolbar: one tab stop, and the arrow keys (Home
 * and End too) move between its items. `selection` makes them a choice: `single` is a radio group (the
 * arrow keys pick), `multiple` toggle buttons (`aria-pressed`); use it controlled (`value` with
 * `valueChange`, or `v-model:value`) or not (`defaultValue`). A group that holds other groups in its slot
 * keeps them together and apart: it has no body, only space between them, and the toolbar's keys reach all
 * of their items. Its look before the glass draws, and where it cannot, comes from `glass.css`
 * (`data-glass-button-group`). Tinted glass is white unless you give the group a colour.
 */
export const GlassButtonGroup = defineComponent({
  name: 'GlassButtonGroup',
  props: {
    /** `tinted` (the default: white, or the group's own background colour) or `clear`, which bends and tints the backdrop. */
    material: withDefault<GlassMaterial>(String, 'tinted'),
    /** Side by side (default) or stacked: which arrow keys move, and how the body is shaped. */
    orientation: withDefault<ButtonGroupOrientation>(String, 'horizontal'),
    /** Height of the items: 28, 32 or 40 px (the body is 8 px, or 4 px for `sm`, taller). Default `md`. */
    size: withDefault<GlassButtonGroupSize>(String, 'md'),
    /** Stops every item from being used. They stay reachable with the arrow keys, so the group keeps its tab stop. */
    disabled: Boolean,
    /** Whether the arrow keys wrap from the last item to the first. Default true. Set on the outermost group. */
    loop: optional<boolean>(Boolean),
    /** `none` (the default: actions), `single` (one item picked, as a radio group) or `multiple` (toggle buttons). Give each item a `value`. */
    selection: withDefault<ButtonGroupSelection>(String, 'none'),
    /** The picked items' values, for a group its owner keeps (`v-model:value`, or with `valueChange`). */
    value: optional<readonly string[]>(Array),
    /** The picked items' values at the start, for a group that keeps its own state. */
    defaultValue: optional<readonly string[]>(Array),
    /** Its own tempo, over the page's (`setGlassTempo`): marked on the group as `data-glass-tempo`, for what changes inside it. Set it on the outermost group. */
    tempo: optional<GlassTempo>(String),
    refraction: glassProps.refraction,
    bevel: glassProps.bevel,
    tint: glassProps.tint,
    backdrop: sourceBackdrop,
    live: glassProps.live,
    interactive: glassProps.interactive,
    pull: glassProps.pull,
    tier: glassProps.tier,
  },
  // The picked values, when the user changes them.
  emits: { 'update:value': carries<string[]>(), valueChange: carries<string[]>() },
  setup(props, { emit, slots }) {
    const self = getCurrentInstance()?.type
    const nested = inject(CHOICE, null) !== null
    const element = shallowRef<HTMLDivElement | null>(null)
    const own = shallowRef<readonly string[]>(props.defaultValue ?? [])
    const picked = computed(() => props.value ?? own.value)
    provide(
      CHOICE,
      computed(() => ({
        selection: props.selection,
        picked: picked.value,
        vertical: props.orientation === 'vertical',
      })),
    )
    const made = useMade(
      element,
      () => ({
        orientation: props.orientation,
        selection: props.selection,
        loop: props.loop,
        refraction: props.refraction,
        bevel: props.bevel,
        tint: props.tint,
        material: props.material,
        backdrop: sourceOf(props.backdrop),
        live: props.live,
        interactive: props.interactive,
        pull: props.pull,
        tier: props.tier,
      }),
      (node, options) =>
        createButtonGroup(node, {
          ...options,
          value: picked.value,
          disabled: props.disabled,
          onValueChange: (next) => {
            if (props.value === undefined) own.value = next
            emit('update:value', next)
            emit('valueChange', next)
            // A choice its owner refuses changes nothing here, so nothing would render: the group is told.
            void settle()
          },
        }),
    )
    const tell = (): void => {
      if (props.value !== undefined) made.value?.setValue(picked.value)
      made.value?.setDisabled(props.disabled)
    }
    const settle = async (): Promise<void> => {
      await nextTick()
      tell()
    }
    onMounted(tell)
    onUpdated(tell)
    return () => {
      const content = slots['default']?.() ?? []
      const frame = holds(content, self)
      return h(
        'div',
        {
          'data-glass': frame ? undefined : '',
          'data-glass-button-group': '',
          'data-glass-size': props.size,
          'data-glass-orientation': props.orientation,
          'data-glass-tempo': props.tempo,
          'data-glass-material': props.material === 'tinted' && !frame ? 'tinted' : undefined,
          role: nested ? 'group' : props.selection === 'single' ? 'radiogroup' : 'toolbar',
          'aria-orientation': nested ? undefined : props.orientation,
          ref: element,
        },
        content,
      )
    }
  },
})

export type GlassButtonGroupProps = PropsOf<typeof GlassButtonGroup>

/** One action of the group: a plain button that lies in the group's glass. */
export const GlassButtonGroupItem = defineComponent({
  name: 'GlassButtonGroupItem',
  props: {
    /** What picks the item in a group with a `selection`. */
    value: optional<string>(String),
    /**
     * The word of an item that is an icon: under the pointer or with the keyboard's focus on it the word
     * comes in beside the icon, and goes again after (under a finger it stays a moment). It is the item's
     * `aria-label` too, unless you give one. `--glass-open: 1` on the item or anything around it keeps the
     * word shown: `class="sm:[--glass-open:1]"` is a label where there is room and an icon that shows
     * its word where there is not.
     */
    reveal: optional<string>(String),
  },
  setup(props, { slots }) {
    const choice = inject(CHOICE, null)
    return () => {
      const selection = choice?.value.selection ?? 'none'
      const on = props.value !== undefined && choice?.value.picked.includes(props.value) === true
      return h(
        'button',
        {
          type: 'button',
          value: props.value,
          'data-glass-item': '',
          'data-glass-reveal': props.reveal === undefined ? undefined : '',
          'data-state': selection === 'none' ? undefined : on ? 'on' : 'off',
          'aria-label': props.reveal,
          role: selection === 'single' ? 'radio' : undefined,
          'aria-checked': selection === 'single' ? on : undefined,
          'aria-pressed': selection === 'multiple' ? on : undefined,
        },
        [
          ...(slots['default']?.() ?? []),
          ...(props.reveal === undefined
            ? []
            : [h('span', { 'data-glass-word': '', 'aria-hidden': 'true' }, [h('span', props.reveal)])]),
        ],
      )
    }
  },
})

export type GlassButtonGroupItemProps = PropsOf<typeof GlassButtonGroupItem>

/** A hairline between two items. It turns with the group. */
export const GlassButtonGroupSeparator = defineComponent({
  name: 'GlassButtonGroupSeparator',
  setup() {
    const choice = inject(CHOICE, null)
    return () =>
      h('span', {
        role: 'separator',
        'aria-orientation': choice?.value.vertical === true ? 'horizontal' : 'vertical',
        'data-glass-separator': '',
      })
  },
})

/** Text that is not a button: a unit, a count, a label for the items next to it. */
export const GlassButtonGroupText = defineComponent({
  name: 'GlassButtonGroupText',
  setup(_props, { slots }) {
    return () => h('span', { 'data-glass-text': '' }, slots['default']?.())
  },
})

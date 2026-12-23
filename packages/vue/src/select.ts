import { createSelect, groupOptions, type GlassTempo } from '@skylence-ai/liquidglass'
import {
  defineComponent,
  h,
  inject,
  nextTick,
  onMounted,
  onUpdated,
  shallowRef,
  ssrContextKey,
  useId,
  type VNode,
} from 'vue'

import { useAway, useMade } from './made.ts'
import { cardProps, carries, optional, sourceBackdrop, type PropsOf } from './props.ts'
import { sourceOf } from './use-glass.ts'

export type GlassSelectOption = {
  value: string
  /** Text only: it is rendered inside an `<option>`, which holds no markup. */
  label: string
  disabled?: boolean | undefined
  /** The name it stands under in the list: the options with the same one are gathered in an `<optgroup>`, where the first of them is. */
  group?: string | undefined
}

export type GlassSelectGroup = {
  /** What names the group. */
  label: string
  options: GlassSelectOption[]
  disabled?: boolean | undefined
}

/**
 * A select whose list is glass, after Liquid Glass UI's GlassSelect: a native `<select>` underneath (the form, the
 * label, `disabled` and `required` act on it) with a glass button and list in front. `class` goes to the wrapper, and
 * a ref to the component has the `<select>` as `select`.
 *
 *     <GlassSelect v-model:value="role" label="Role" :options="[{ value: 'admin', label: 'Admin' }]" />
 */
export const GlassSelect = defineComponent({
  name: 'GlassSelect',
  props: {
    /** What names the select, above its button (or the `label` slot). */
    label: optional<string>(String),
    /** The options, or groups of them. The value of an option is a string; `''` is the one that means nothing is chosen. */
    options: { type: optional<readonly (GlassSelectOption | GlassSelectGroup)[]>(Array).type, required: true },
    /** The chosen value, for a select its owner keeps (`v-model:value`, or with `valueChange`). */
    value: optional<string>(String),
    /** The value to start with, for one of its own. Without one nothing is chosen and `placeholder` shows. */
    defaultValue: optional<string>(String),
    /** What shows while nothing is chosen. */
    placeholder: optional<string>(String),
    /** A field over the options that narrows them as you type, by their label or their group's name; the text is its placeholder and its name (`Search cities`). For a long list. */
    search: optional<string>(String),
    /** Shown when nothing matches the search. Default `No results`. */
    empty: optional<string>(String),
    /** What a screen reader is told of the search, given how many options match (0 too). Default: `empty`, `1 result`, `2 results`. */
    status: optional<(results: number) => string>(Function),
    disabled: optional<boolean>(Boolean),
    required: optional<boolean>(Boolean),
    /** The name the form sends the value under. */
    name: optional<string>(String),
    /** The gap between the button and the list, in px (default 12). */
    sideOffset: optional<number>(Number),
    /** The glass's tint (0 to 1, default 0.6). */
    tint: cardProps.tint,
    /** The glass's frost in CSS px (default 10.25). */
    blur: cardProps.blur,
    /** The picture of the page behind the list, or a ref to it (the webgl2 tier); without one it is the css material. */
    backdrop: sourceBackdrop,
    live: cardProps.live,
    tier: cardProps.tier,
    /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
    tempo: optional<GlassTempo>(String),
  },
  emits: {
    // The visitor chose a value.
    'update:value': carries<string>(),
    valueChange: carries<string>(),
    // The list opened or closed.
    openChange: carries<boolean>(),
  },
  setup(props, { emit, expose, slots }) {
    const id = useId()
    const select = shallowRef<HTMLSelectElement | null>(null)
    // Whether the list was open when a new look took the select down: the one made again opens with it.
    let open = false
    const away = useAway()
    const made = useMade(
      select,
      () =>
        away.value
          ? null
          : {
              search: props.search,
              empty: props.empty,
              sideOffset: props.sideOffset,
              tint: props.tint,
              blur: props.blur,
              backdrop: sourceOf(props.backdrop),
              live: props.live,
              tier: props.tier,
            },
      (node, options) => {
        const it = createSelect(node, {
          ...options,
          status: (results) => props.status?.(results),
          open,
          onOpenChange: (now) => {
            emit('openChange', now)
          },
        })
        return {
          sync: () => {
            it.sync()
          },
          setTempo: (tempo: GlassTempo | undefined) => {
            it.setTempo(tempo)
          },
          destroy: () => {
            // (Its page has been put away: the list is shut when the page comes back, and says so now.)
            if (away.value) it.close()
            ;({ open } = it)
            it.destroy()
          },
        }
      },
    )
    /** Puts the select at what its owner says, and has the core read it again. (A new tempo leaves an open list open.) */
    const write = (): void => {
      const node = select.value
      const { value } = props
      if (node !== null && value !== undefined && node.value !== value) node.value = value
      made.value?.sync()
      made.value?.setTempo(props.tempo)
    }
    onMounted(write)
    onUpdated(write)
    const changed = async (event: Event): Promise<void> => {
      if (!(event.target instanceof HTMLSelectElement)) return
      const { value } = event.target
      emit('update:value', value)
      emit('valueChange', value)
      // A choice its owner refuses does not stay.
      await nextTick()
      write()
    }
    expose({ select })
    // The option it is rendered with chosen: what is chosen after that is the select's. On the page an owner's value is
    // written on the select itself (`write`), so the markup says it on the server only.
    const first =
      inject(ssrContextKey, null) === null && props.value !== undefined
        ? null
        : (props.value ?? props.defaultValue ?? '')
    const chosen = (value: string): { selected?: true } => (value === first ? { selected: true } : {})
    const option = ({ value, label, disabled }: GlassSelectOption): VNode =>
      h('option', { key: value, value, disabled: disabled === true, ...chosen(value) }, label)
    return () =>
      h('div', { 'data-glass-select': '' }, [
        h('label', { for: id, 'data-glass-select-name': '' }, slots['label']?.() ?? props.label),
        h(
          'select',
          {
            id,
            name: props.name,
            disabled: props.disabled,
            required: props.required,
            onChange: changed,
            ref: select,
          },
          [
            h('option', { value: '', disabled: true, hidden: true, ...chosen('') }, props.placeholder ?? ''),
            ...groupOptions<GlassSelectOption>(props.options).map((entry) =>
              'options' in entry
                ? h(
                    'optgroup',
                    { key: entry.label, label: entry.label, disabled: entry.disabled === true },
                    entry.options.map((of) => option(of)),
                  )
                : option(entry),
            ),
          ],
        ),
      ])
  },
})

export type GlassSelectProps = PropsOf<typeof GlassSelect>

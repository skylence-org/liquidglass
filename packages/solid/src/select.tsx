import { createSelect, groupOptions, type GlassTempo } from '@skylence-ai/liquidglass'
import { createEffect, createMemo, createUniqueId, Show, splitProps, untrack, type Accessor, type JSX } from 'solid-js'
import { isServer } from 'solid-js/web'

import { give, outside, outsideKeys } from './field.ts'
import { Keyed } from './keyed.tsx'
import { useMade } from './made.ts'
import { sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassSelectOption = {
  value: string
  /** Text only: it is rendered inside an `<option>`, which holds no markup. */
  label: string | number
  disabled?: boolean | undefined
  /** The name it stands under in the list: the options with the same one are gathered in an `<optgroup>`, where the first of them is. */
  group?: string | undefined
}

export type GlassSelectGroup = {
  /** What names the group. */
  label: string
  options: readonly GlassSelectOption[]
  disabled?: boolean | undefined
}

export type GlassSelectProps = {
  /** What names the select, above its button. */
  label: JSX.Element
  /** The options, or groups of them. The value of an option is a string; `''` is the one that means nothing is chosen. */
  options: readonly (GlassSelectOption | GlassSelectGroup)[]
  /** The chosen value, for a select its owner keeps: change it from `onValueChange`. */
  value?: string | undefined
  /** The value to start with, for one of its own. Without one nothing is chosen and `placeholder` shows. */
  defaultValue?: string | undefined
  /** The visitor chose a value. */
  onValueChange?: ((value: string) => void) | undefined
  /** What shows while nothing is chosen. */
  placeholder?: string | undefined
  /** A field over the options that narrows them as you type, by their label or their group's name; the text is its placeholder and its name (`Search cities`). For a long list. */
  search?: string | undefined
  /** Shown when nothing matches the search. Default `No results`. */
  empty?: string | undefined
  /** What a screen reader is told of the search, given how many options match (0 too). Default: `empty`, `1 result`, `2 results`. */
  status?: ((results: number) => string) | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  /** The name the form sends the value under. */
  name?: string | undefined
  /** The list opened or closed. */
  onOpenChange?: ((open: boolean) => void) | undefined
  /** The gap between the button and the list, in px (default 12). */
  sideOffset?: number | undefined
  /** The glass's tint (0 to 1, default 0.6). */
  tint?: number | undefined
  /** The glass's frost in CSS px (default 10.25). */
  blur?: number | undefined
  /** The picture of the page behind the list, or a function that returns it (the webgl2 tier); without one it is the css material. */
  backdrop?: SourceBackdrop
  live?: boolean | undefined
  tier?: UseGlassOptions['tier']
  /** `quick`: it opens in 250 ms, not 400 (Emil Kowalski's timings), the same motion played faster. Default: the page's tempo (`setGlassTempo`), else `default`. */
  tempo?: GlassTempo | undefined
  /** On the wrapper. */
  class?: string | undefined
  classList?: Record<string, boolean | undefined> | undefined
  style?: JSX.CSSProperties | string | undefined
  /** The `<select>`. */
  ref?: HTMLSelectElement | ((element: HTMLSelectElement) => void) | undefined
}

type Entry = GlassSelectOption | GlassSelectGroup
/** Reads every option's value, for an effect that follows them. */
const track = (entries: readonly Entry[]): string[] =>
  entries.flatMap((entry) => ('options' in entry ? track(entry.options) : entry.value))
/** What tells an entry apart: a group by its label, an option by its value. */
const keyOf = (entry: Entry): string => ('options' in entry ? `group ${entry.label}` : `option ${entry.value}`)

/** The `<option>`s, told apart by their value: options written anew keep their elements, and the one that is chosen. */
function Options(props: { options: readonly GlassSelectOption[]; first: string | null }): JSX.Element {
  return (
    <Keyed each={props.options} by={(option) => option.value}>
      {(option) => <Option option={option()} first={props.first} />}
    </Keyed>
  )
}

function Option(props: { option: GlassSelectOption; first: string | null }): JSX.Element {
  return (
    <option
      value={props.option.value}
      disabled={props.option.disabled === true}
      {...{ 'bool:selected': untrack(() => props.option.value === props.first) }}
    >
      {props.option.label}
    </option>
  )
}

/** The core select on the element, for as long as it is mounted. Returns what writes the owner's value in it. */
function useCoreSelect(select: () => HTMLSelectElement | undefined, props: GlassSelectProps): Accessor<void> {
  // Whether the list was open when a new look took the select down: the one made again opens with it.
  let open = false
  const made = useMade(
    select,
    () => ({
      search: props.search,
      empty: props.empty,
      sideOffset: props.sideOffset,
      tint: props.tint,
      blur: props.blur,
      backdrop: sourceOf(props.backdrop),
      live: props.live,
      tier: props.tier,
    }),
    (node, options) => {
      const it = createSelect(node, {
        ...options,
        status: (results) => props.status?.(results),
        open,
        onOpenChange: (now) => props.onOpenChange?.(now),
      })
      return {
        sync: () => {
          it.sync()
        },
        setTempo: (tempo: GlassTempo | undefined) => {
          it.setTempo(tempo)
        },
        destroy: () => {
          ;({ open } = it)
          it.destroy()
        },
      }
    },
  )
  const write = (): void => {
    const node = select()
    const { value } = props
    if (node !== undefined && value !== undefined && node.value !== value) node.value = value
    made()?.sync()
  }
  createEffect(() => {
    // Options that come later may be the ones the value is of.
    track(props.options)
    write()
  })
  // (A new tempo leaves an open list open.)
  createEffect(() => {
    made()?.setTempo(props.tempo)
  })
  return () => {
    untrack(write)
  }
}

/**
 * A select whose list is glass, after Liquid Glass UI's GlassSelect: a native `<select>` underneath (the form, the
 * label, `disabled` and `required` act on it) with a glass button and list in front. `class`, `classList` and
 * `style` go to the wrapper, `ref` to the `<select>`.
 *
 *     <GlassSelect label="Role" placeholder="Pick a role" options={[{ value: 'admin', label: 'Admin' }]} />
 */
export function GlassSelect(props: GlassSelectProps): JSX.Element {
  const [look] = splitProps(props, outsideKeys)
  const id = `glass-select-${createUniqueId()}`
  let select: HTMLSelectElement | undefined
  const settle = useCoreSelect(() => select, props)
  // The option it is rendered with chosen: what is chosen after that is the select's. On the page an owner's value is
  // written in the select itself, so the markup says it on the server only.
  const first = untrack(() =>
    !isServer && props.value !== undefined ? null : (props.value ?? props.defaultValue ?? ''),
  )
  return (
    <div data-glass-select="" {...outside(look)}>
      <label for={id} data-glass-select-name="">
        {props.label}
      </label>
      <select
        id={id}
        name={props.name}
        disabled={props.disabled}
        required={props.required}
        onChange={(event) => {
          props.onValueChange?.(event.currentTarget.value)
          // A choice its owner refuses does not stay.
          settle()
        }}
        ref={(node) => {
          select = node
          give(props.ref, node)
        }}
      >
        <option value="" disabled hidden {...{ 'bool:selected': first === '' }}>
          {props.placeholder ?? ''}
        </option>
        <Keyed each={groupOptions<GlassSelectOption>(props.options)} by={keyOf}>
          {(entry) => {
            // (An entry of the same key is of the same kind.)
            const now = createMemo(() => {
              const one = entry()
              return 'options' in one ? { group: one } : { option: one }
            })
            return (
              <Show
                when={now().group}
                fallback={<Show when={now().option}>{(one) => <Option option={one()} first={first} />}</Show>}
              >
                {(group) => (
                  <optgroup label={group().label} disabled={group().disabled === true}>
                    <Options options={group().options} first={first} />
                  </optgroup>
                )}
              </Show>
            )
          }}
        </Keyed>
      </select>
    </div>
  )
}

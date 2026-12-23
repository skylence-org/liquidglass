import {
  createButtonGroup,
  type ButtonGroupOrientation,
  type ButtonGroupSelection,
  type GlassTempo,
} from '@skylence-ai/liquidglass'
import {
  children,
  createContext,
  createEffect,
  createSignal,
  mergeProps,
  onCleanup,
  Show,
  splitProps,
  untrack,
  useContext,
  type Accessor,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { give } from './field.ts'
import { useMade } from './made.ts'
import { sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassButtonGroupSize = 'sm' | 'md' | 'lg'

export type GlassButtonGroupProps = ComponentProps<'div'> &
  Pick<UseGlassOptions, 'refraction' | 'bevel' | 'tint' | 'material' | 'live' | 'interactive' | 'pull' | 'tier'> & {
    /** The image or canvas under the group, or a function that returns it, for clear glass. */
    backdrop?: SourceBackdrop
    /** Side by side (default) or stacked: which arrow keys move, and how the body is shaped. */
    orientation?: ButtonGroupOrientation | undefined
    /** Height of the items: 28, 32 or 40 px (the body is 8 px, or 4 px for `sm`, taller). Default `md`. */
    size?: GlassButtonGroupSize | undefined
    /** Stops every item from being used. They stay reachable with the arrow keys, so the group keeps its tab stop. */
    disabled?: boolean | undefined
    /** Whether the arrow keys wrap from the last item to the first. Default true. Set on the outermost group. */
    loop?: boolean | undefined
    /** `none` (the default: actions), `single` (one item picked, as a radio group) or `multiple` (toggle buttons). Give each item a `value`. */
    selection?: ButtonGroupSelection | undefined
    /** The picked items' values, for a group its owner keeps (with `onValueChange`). */
    value?: readonly string[] | undefined
    /** The picked items' values at the start, for a group that keeps its own state. */
    defaultValue?: readonly string[] | undefined
    /** Called with the picked values when the user changes them. */
    onValueChange?: ((value: string[]) => void) | undefined
    /** Its own tempo, over the page's (`setGlassTempo`): marked on the group as `data-glass-tempo`, for what changes inside it. Set it on the outermost group. */
    tempo?: GlassTempo | undefined
  }

/** What the parts of a group read. There is one wherever a group is around: the outermost group is the toolbar, the groups in it are its groups. */
type Choice = {
  selection: Accessor<ButtonGroupSelection>
  picked: Accessor<readonly string[]>
  vertical: Accessor<boolean>
  /** Said by a group inside, for as long as it is there. */
  hold: () => void
}
const ChoiceContext = createContext<Choice>()

/**
 * Related buttons in one body of glass, after Liquid Glass UI's GlassButtonGroup: the items are plain
 * `<button>`s (`GlassButtonGroupItem`) in a body that is a button's glass, so pointing at any of them swells
 * the whole body and a press grows it. The group is a toolbar: one tab stop, and the arrow keys (Home
 * and End too) move between its items. `selection` makes them a choice: `single` is a radio group (the
 * arrow keys pick), `multiple` toggle buttons (`aria-pressed`); use it controlled (`value` and
 * `onValueChange`) or not (`defaultValue`). A group that holds other groups keeps them together and
 * apart: it has no body, only space between them, and the toolbar's keys reach all of their items.
 * Its look before the glass draws, and where it cannot, comes from `glass.css`
 * (`data-glass-button-group`). Tinted glass is white unless you give the group a colour.
 */
export function GlassButtonGroup(props: GlassButtonGroupProps): JSX.Element {
  const [options, state, local, rest] = splitProps(
    mergeProps({ orientation: 'horizontal', selection: 'none', material: 'tinted', size: 'md' } as const, props),
    [
      'orientation',
      'selection',
      'loop',
      'refraction',
      'bevel',
      'tint',
      'material',
      'live',
      'interactive',
      'pull',
      'tier',
    ],
    ['value', 'defaultValue', 'onValueChange', 'disabled'],
    ['backdrop', 'size', 'tempo', 'ref', 'children'],
  )
  const around = useContext(ChoiceContext)
  around?.hold()
  let element: HTMLDivElement | undefined
  const [own, setOwn] = createSignal(untrack(() => state.defaultValue ?? []))
  const [held, setHeld] = createSignal(0)
  /** Whether it holds groups: a frame. */
  const frame = (): boolean => held() > 0
  const picked = (): readonly string[] => state.value ?? own()
  const made = useMade(
    () => element,
    () => ({ ...options, backdrop: sourceOf(local.backdrop) }),
    (node, now) => {
      const group = createButtonGroup(node, {
        ...now,
        value: picked(),
        disabled: state.disabled === true,
        onValueChange: (next) => {
          if (state.value === undefined) setOwn(next)
          state.onValueChange?.(next)
          // A choice its owner refuses changes nothing here: the group is told what stands.
          group.setValue(untrack(picked))
        },
      })
      return group
    },
  )
  createEffect(() => {
    made()?.setValue(picked())
  })
  createEffect(() => {
    made()?.setDisabled(state.disabled === true)
  })
  /** The element, made after what is in it: a group that holds groups has no body of its own, and they say so as they are made. */
  function Body(): JSX.Element {
    const content = children(() => local.children)
    return (
      <div
        data-glass={frame() ? undefined : ''}
        data-glass-button-group=""
        data-glass-size={local.size}
        data-glass-orientation={options.orientation}
        data-glass-tempo={local.tempo}
        data-glass-material={options.material === 'tinted' && !frame() ? 'tinted' : undefined}
        role={around === undefined ? (options.selection === 'single' ? 'radiogroup' : 'toolbar') : 'group'}
        aria-orientation={around === undefined ? options.orientation : undefined}
        {...rest}
        ref={(node) => {
          element = node
          give(local.ref, node)
        }}
      >
        {content()}
      </div>
    )
  }
  return (
    <ChoiceContext.Provider
      value={{
        selection: () => options.selection,
        picked,
        vertical: () => options.orientation === 'vertical',
        hold: () => {
          setHeld((count) => count + 1)
          onCleanup(() => setHeld((count) => count - 1))
        },
      }}
    >
      <Body />
    </ChoiceContext.Provider>
  )
}

export type GlassButtonGroupItemProps = Omit<ComponentProps<'button'>, 'value'> & {
  /** What picks the item in a group with a `selection`. */
  value?: string | undefined
  /**
   * The word of an item that is an icon: under the pointer or with the keyboard's focus on it the word
   * comes in beside the icon, and goes again after (under a finger it stays a moment). It is the item's
   * `aria-label` too, unless you give one. `--glass-open: 1` on the item or anything around it keeps the
   * word shown: `class="sm:[--glass-open:1]"` is a label where there is room and an icon that shows
   * its word where there is not.
   */
  reveal?: string | undefined
}

/** One action of the group: a plain button that lies in the group's glass. */
export function GlassButtonGroupItem(props: GlassButtonGroupItemProps): JSX.Element {
  const [local, rest] = splitProps(props, ['value', 'reveal', 'children'])
  const choice = useContext(ChoiceContext)
  const selection = (): ButtonGroupSelection => choice?.selection() ?? 'none'
  const on = (): boolean => local.value !== undefined && choice?.picked().includes(local.value) === true
  return (
    <button
      type="button"
      {...{ 'attr:value': local.value }}
      data-glass-item=""
      data-glass-reveal={local.reveal === undefined ? undefined : ''}
      data-state={selection() === 'none' ? undefined : on() ? 'on' : 'off'}
      aria-label={local.reveal}
      role={selection() === 'single' ? 'radio' : undefined}
      aria-checked={selection() === 'single' ? on() : undefined}
      aria-pressed={selection() === 'multiple' ? on() : undefined}
      {...rest}
    >
      {local.children}
      <Show when={local.reveal !== undefined}>
        <span data-glass-word="" aria-hidden="true">
          <span>{local.reveal}</span>
        </span>
      </Show>
    </button>
  )
}

/** A hairline between two items. It turns with the group. */
export function GlassButtonGroupSeparator(props: Omit<ComponentProps<'span'>, 'children'>): JSX.Element {
  const choice = useContext(ChoiceContext)
  return (
    <span
      role="separator"
      aria-orientation={choice?.vertical() === true ? 'horizontal' : 'vertical'}
      data-glass-separator=""
      {...props}
    />
  )
}

/** Text that is not a button: a unit, a count, a label for the items next to it. */
export function GlassButtonGroupText(props: ComponentProps<'span'>): JSX.Element {
  return <span data-glass-text="" {...props} />
}

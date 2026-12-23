import {
  createButtonGroup,
  type ButtonGroupOrientation,
  type ButtonGroupSelection,
  type GlassButtonGroup as ButtonGroup,
  type GlassButtonGroupOptions,
  type GlassMaterial,
  type GlassTempo,
} from '@skylence-ai/liquidglass'
import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type Ref,
  type RefObject,
} from 'react'

import { sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassButtonGroupSize = 'sm' | 'md' | 'lg'

export type GlassButtonGroupProps = Omit<ComponentPropsWithoutRef<'div'>, 'defaultValue'> &
  Pick<UseGlassOptions, 'refraction' | 'bevel' | 'tint' | 'live' | 'interactive' | 'pull' | 'tier'> & {
    backdrop?: SourceBackdrop
    /** `tinted` (the default: white, or the group's own background colour) or `clear`, which bends and tints the backdrop. */
    material?: GlassMaterial | undefined
    ref?: Ref<HTMLDivElement> | undefined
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
    /** The picked items' values, for a group you control (with `onValueChange`). */
    value?: readonly string[] | undefined
    /** The picked items' values at the start, for a group that keeps its own state. */
    defaultValue?: readonly string[] | undefined
    /** Called with the picked values when the user changes them. */
    onValueChange?: ((value: string[]) => void) | undefined
    /** Its own tempo, over the page's (`setGlassTempo`): marked on the group as `data-glass-tempo`, for what changes inside it. Set it on the outermost group. */
    tempo?: GlassTempo | undefined
  }

/** What the hook gives back: the picked values, what the markup needs of the behaviour's props, and the rest of the props. */
type Used = {
  picked: readonly string[]
  orientation: ButtonGroupOrientation
  selection: ButtonGroupSelection
  material: GlassMaterial
  markup: ReturnType<typeof withoutBehaviour>
}

const NONE: readonly string[] = []

/** The props that belong to the group's element: everything but what the core group takes. */
function withoutBehaviour(props: GlassButtonGroupProps): ComponentPropsWithoutRef<'div'> & {
  size?: GlassButtonGroupSize | undefined
  tempo?: GlassTempo | undefined
  ref?: Ref<HTMLDivElement> | undefined
} {
  const {
    orientation: _orientation,
    selection: _selection,
    value: _value,
    defaultValue: _defaultValue,
    onValueChange: _onValueChange,
    disabled: _disabled,
    loop: _loop,
    refraction: _refraction,
    bevel: _bevel,
    tint: _tint,
    material: _material,
    backdrop: _backdrop,
    live: _live,
    interactive: _interactive,
    pull: _pull,
    tier: _tier,
    ...markup
  } = props
  return markup
}

/** The core group's options, from the props: only what was given. */
function optionsOf(
  props: GlassButtonGroupProps,
  picked: readonly string[],
  choose: (value: string[]) => void,
): GlassButtonGroupOptions {
  const {
    orientation = 'horizontal',
    selection = 'none',
    loop,
    disabled,
    refraction,
    bevel,
    tint,
    material = 'tinted',
  } = props
  const { live, interactive, pull, tier } = props
  const source = sourceOf(props.backdrop)
  return {
    orientation,
    selection,
    value: picked,
    onValueChange: choose,
    ...(loop === undefined ? {} : { loop }),
    ...(disabled === undefined ? {} : { disabled }),
    ...(refraction === undefined ? {} : { refraction }),
    ...(bevel === undefined ? {} : { bevel }),
    ...(tint === undefined ? {} : { tint }),
    material,
    ...(source === undefined ? {} : { backdrop: source }),
    ...(live === undefined ? {} : { live }),
    ...(interactive === undefined ? {} : { interactive }),
    ...(pull === undefined ? {} : { pull }),
    ...(tier === undefined ? {} : { tier }),
  }
}

/**
 * Makes the element a core button group and keeps its choice: the picked values, which the owner
 * controls (`value`) or the group keeps (`defaultValue`). Returns them, and the props that are the
 * markup's (the rest go to the group's element).
 */
export function useButtonGroup(element: RefObject<HTMLDivElement | null>, props: GlassButtonGroupProps): Used {
  const { orientation = 'horizontal', selection = 'none', value, defaultValue, onValueChange, disabled, loop } = props
  const { refraction, bevel, tint, material = 'tinted', backdrop, live, interactive, pull, tier } = props
  const made = useRef<ButtonGroup | null>(null)
  const [own, setOwn] = useState<readonly string[]>(defaultValue ?? NONE)
  // A choice its owner refuses changes nothing here: it renders all the same, and the group is told what stands.
  const [, answer] = useReducer((asked: number) => asked + 1, 0)

  const controlled = value !== undefined
  const picked = value ?? own
  // What the group's own listeners need, as of the last render.
  const latest = useRef({ props, picked, controlled, onValueChange })
  useLayoutEffect(() => {
    latest.current = { props, picked, controlled, onValueChange }
  })
  useEffect(() => {
    const node = element.current
    const now = latest.current
    const choose = (next: string[]): void => {
      if (latest.current.controlled) answer()
      else setOwn(next)
      latest.current.onValueChange?.(next)
    }
    const group = node === null ? null : createButtonGroup(node, optionsOf(now.props, now.picked, choose))
    made.current = group
    return () => {
      group?.destroy()
      made.current = null
    }
  }, [
    element,
    orientation,
    selection,
    loop,
    refraction,
    bevel,
    tint,
    material,
    backdrop,
    live,
    interactive,
    pull,
    tier,
  ])
  useLayoutEffect(() => {
    if (controlled) made.current?.setValue(picked)
    made.current?.setDisabled(disabled === true)
  })
  return { picked, orientation, selection, material, markup: withoutBehaviour(props) }
}

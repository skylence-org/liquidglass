import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useRef,
  type ComponentPropsWithoutRef,
  type ComponentPropsWithRef,
  type ReactElement,
  type Ref,
} from 'react'

import { useRefs } from './use-glass.ts'
import { useButtonGroup, type GlassButtonGroupProps } from './use-button-group.ts'

export type { GlassButtonGroupProps, GlassButtonGroupSize } from './use-button-group.ts'

type Choice = { selection: string; picked: readonly string[]; vertical: boolean }

const ChoiceContext = createContext<Choice>({ selection: 'none', picked: [], vertical: false })
/** Whether a group is around: the outermost group is the toolbar, the groups in it are its groups. */
const Within = createContext(false)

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
export function GlassButtonGroup(props: GlassButtonGroupProps): ReactElement {
  const nested = useContext(Within)
  const element = useRef<HTMLDivElement | null>(null)
  const { picked, orientation, selection, material, markup } = useButtonGroup(element, props)
  const { size = 'md', tempo, ref, children, ...rest } = markup
  const frame = Children.toArray(children).some((child) => isValidElement(child) && child.type === GlassButtonGroup)
  const role = nested ? 'group' : selection === 'single' ? 'radiogroup' : 'toolbar'
  return (
    <Within.Provider value>
      <ChoiceContext.Provider value={{ selection, picked, vertical: orientation === 'vertical' }}>
        <div
          data-glass={frame ? undefined : ''}
          data-glass-button-group=""
          data-glass-size={size}
          data-glass-orientation={orientation}
          data-glass-tempo={tempo}
          data-glass-material={material === 'tinted' && !frame ? 'tinted' : undefined}
          role={role}
          aria-orientation={nested ? undefined : orientation}
          {...rest}
          ref={useRefs(element, ref)}
        >
          {children}
        </div>
      </ChoiceContext.Provider>
    </Within.Provider>
  )
}

export type GlassButtonGroupItemProps = Omit<ComponentPropsWithoutRef<'button'>, 'value'> & {
  ref?: Ref<HTMLButtonElement> | undefined
  /** What picks the item in a group with a `selection`. */
  value?: string | undefined
  /**
   * The word of an item that is an icon: under the pointer or with the keyboard's focus on it the word
   * comes in beside the icon, and goes again after (under a finger it stays a moment). It is the item's
   * `aria-label` too, unless you give one. `--glass-open: 1` on the item or anything around it keeps the
   * word shown: `className="sm:[--glass-open:1]"` is a label where there is room and an icon that shows
   * its word where there is not.
   */
  reveal?: string | undefined
}

/** One action of the group: a plain button that lies in the group's glass. */
export function GlassButtonGroupItem({
  reveal,
  value,
  type = 'button',
  children,
  ref,
  ...props
}: GlassButtonGroupItemProps): ReactElement {
  const { selection, picked } = useContext(ChoiceContext)
  const on = value !== undefined && picked.includes(value)
  const state =
    selection === 'single'
      ? { role: 'radio', 'aria-checked': on }
      : selection === 'multiple'
        ? { 'aria-pressed': on }
        : {}
  return (
    <button
      type={type}
      value={value}
      data-glass-item=""
      data-glass-reveal={reveal === undefined ? undefined : ''}
      data-state={selection === 'none' ? undefined : on ? 'on' : 'off'}
      aria-label={reveal}
      {...state}
      {...props}
      ref={ref}
    >
      {children}
      {reveal === undefined ? null : (
        <span data-glass-word="" aria-hidden="true">
          <span>{reveal}</span>
        </span>
      )}
    </button>
  )
}

/** A hairline between two items. It turns with the group. */
export function GlassButtonGroupSeparator(props: Omit<ComponentPropsWithRef<'span'>, 'children'>): ReactElement {
  const { vertical } = useContext(ChoiceContext)
  return (
    <span role="separator" aria-orientation={vertical ? 'horizontal' : 'vertical'} data-glass-separator="" {...props} />
  )
}

/** Text that is not a button: a unit, a count, a label for the items next to it. */
export function GlassButtonGroupText({ children, ...props }: ComponentPropsWithRef<'span'>): ReactElement {
  return (
    <span data-glass-text="" {...props}>
      {children}
    </span>
  )
}

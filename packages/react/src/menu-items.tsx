import { listenSelect, type MenuSelection } from '@skylence-ai/liquidglass'
import {
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from 'react'

import { RadioContext, useMenu, type MenuState, type RadioState } from './menu-context.ts'
import { useRefs } from './use-glass.ts'

/** What a press on an item says; `preventDefault()` keeps the menu open (and a checkbox or a radio as it was). */
export type GlassMenuSelectEvent = CustomEvent<MenuSelection>

type ItemProps = {
  /** The item's value, told in the select event (`event.detail.value`). */
  value?: string | undefined
  /** It cannot be chosen or focused by the arrows. */
  disabled?: boolean | undefined
  /** It is chosen. */
  onSelect?: ((event: GlassMenuSelectEvent) => void) | undefined
}

/** Calls `handle` for the presses on the element, with what the latest render holds. */
function useSelect(handle: (event: GlassMenuSelectEvent) => void): { current: HTMLButtonElement | null } {
  const element = useRef<HTMLButtonElement | null>(null)
  const latest = useRef(handle)
  useLayoutEffect(() => {
    latest.current = handle
  })
  useEffect(() => {
    const node = element.current
    const off =
      node === null
        ? null
        : listenSelect(
            node,
            (event) => {
              latest.current(event)
            },
            true,
          )
    return () => {
      off?.()
    }
  }, [])
  return element
}

export type GlassMenuItemProps = ItemProps & {
  ref?: React.Ref<HTMLButtonElement> | undefined
  /** Painted red: an action that cannot be taken back. */
  destructive?: boolean | undefined
} & Omit<ComponentPropsWithoutRef<'button'>, 'value' | 'onSelect'>

/** An action. Pressed (click, Enter, Space) it says so (`onSelect`) and the menu closes. */
export function GlassMenuItem({
  value,
  disabled = false,
  destructive = false,
  onSelect,
  ref,
  type = 'button',
  ...props
}: GlassMenuItemProps): ReactElement {
  const element = useSelect((event) => onSelect?.(event))
  return (
    <button
      data-glass-menu-item=""
      data-value={value}
      data-disabled={disabled ? '' : undefined}
      data-destructive={destructive ? '' : undefined}
      aria-disabled={disabled ? true : undefined}
      type={type}
      {...props}
      ref={useRefs(element, ref)}
    />
  )
}

/**
 * Closes the menu after a choice that React answered itself, when the item asks for it with `data-close-on-select`
 * (the core only does it for a choice it handled: React's items prevent the core's, the state being React's).
 */
function closeOnSelect(menu: MenuState, event: GlassMenuSelectEvent): void {
  const { target } = event
  if (target instanceof HTMLElement && Object.hasOwn(target.dataset, 'closeOnSelect')) menu.dismiss({ reason: 'close' })
}

/** The checked state of a checkbox that is controlled (`checked`) or not (`defaultChecked`). */
function useChecked(
  checked: boolean | undefined,
  defaultChecked: boolean,
  onCheckedChange: ((checked: boolean) => void) | undefined,
): [boolean, (next: boolean) => void] {
  const [state, setState] = useState(defaultChecked)
  const change = useCallback(
    (next: boolean): void => {
      if (checked === undefined) setState(next)
      onCheckedChange?.(next)
    },
    [checked, onCheckedChange],
  )
  return [checked ?? state, change]
}

export type GlassMenuCheckboxItemProps = ItemProps & {
  /** Whether it is checked (controlled). */
  checked?: boolean | undefined
  defaultChecked?: boolean | undefined
  onCheckedChange?: ((checked: boolean) => void) | undefined
  ref?: React.Ref<HTMLButtonElement> | undefined
} & Omit<ComponentPropsWithoutRef<'button'>, 'value' | 'onSelect' | 'defaultChecked'>

/** A choice that is on or off. Pressed it flips and the menu stays open (`preventDefault()` in `onSelect` leaves it). */
export function GlassMenuCheckboxItem({
  value,
  disabled = false,
  checked,
  defaultChecked = false,
  onCheckedChange,
  onSelect,
  ref,
  type = 'button',
  ...props
}: GlassMenuCheckboxItemProps): ReactElement {
  const menu = useMenu()
  const [isChecked, change] = useChecked(checked, defaultChecked, onCheckedChange)
  const element = useSelect((event) => {
    onSelect?.(event)
    // The state is React's: the core leaves the attribute alone.
    const answered = event.defaultPrevented
    event.preventDefault()
    if (answered) return
    change(event.detail.checked)
    closeOnSelect(menu, event)
  })
  return (
    <button
      data-glass-menu-checkbox-item=""
      data-value={value}
      data-disabled={disabled ? '' : undefined}
      data-state={isChecked ? 'checked' : 'unchecked'}
      aria-checked={isChecked}
      aria-disabled={disabled ? true : undefined}
      type={type}
      {...props}
      ref={useRefs(element, ref)}
    />
  )
}

export type GlassMenuRadioGroupProps = {
  ref?: React.Ref<HTMLDivElement> | undefined
  /** The chosen value (controlled). */
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string) => void) | undefined
  children?: ReactNode
} & Omit<ComponentPropsWithoutRef<'div'>, 'defaultValue' | 'onChange'>

/** Radio items of which one is chosen. */
export function GlassMenuRadioGroup({
  value,
  defaultValue,
  onValueChange,
  ...props
}: GlassMenuRadioGroupProps): ReactElement {
  const [state, setState] = useState(defaultValue)
  const change = useCallback(
    (next: string): void => {
      if (value === undefined) setState(next)
      onValueChange?.(next)
    },
    [value, onValueChange],
  )
  const chosen = value ?? state
  const context = useMemo<RadioState>(() => ({ value: chosen, change }), [chosen, change])
  return (
    <RadioContext value={context}>
      <div data-glass-menu-radio-group="" {...props} />
    </RadioContext>
  )
}

export type GlassMenuRadioItemProps = Omit<ItemProps, 'value'> & {
  /** What the group's value is when this one is chosen. */
  value: string
  ref?: React.Ref<HTMLButtonElement> | undefined
} & Omit<ComponentPropsWithoutRef<'button'>, 'value' | 'onSelect'>

/** One choice of a radio group: pressed it is the group's value, and the menu stays open. */
export function GlassMenuRadioItem({
  value,
  disabled = false,
  onSelect,
  ref,
  type = 'button',
  ...props
}: GlassMenuRadioItemProps): ReactElement {
  const group = use(RadioContext)
  if (group === null) throw new Error('A GlassMenuRadioItem must be inside a GlassMenuRadioGroup.')
  const menu = useMenu()
  const checked = group.value === value
  const element = useSelect((event) => {
    onSelect?.(event)
    const answered = event.defaultPrevented
    event.preventDefault()
    if (answered) return
    group.change(value)
    closeOnSelect(menu, event)
  })
  return (
    <button
      data-glass-menu-radio-item=""
      data-value={value}
      data-disabled={disabled ? '' : undefined}
      data-state={checked ? 'checked' : 'unchecked'}
      aria-checked={checked}
      aria-disabled={disabled ? true : undefined}
      type={type}
      {...props}
      ref={useRefs(element, ref)}
    />
  )
}

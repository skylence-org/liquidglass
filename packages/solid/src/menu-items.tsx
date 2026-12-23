import { listenSelect, type MenuSelection } from '@skylence-ai/liquidglass'
import {
  createSignal,
  mergeProps,
  onCleanup,
  onMount,
  splitProps,
  untrack,
  useContext,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { give } from './field.ts'
import { RadioContext, useMenu } from './menu-context.ts'

/** What a press on an item says; `preventDefault()` keeps the menu open (and a checkbox or a radio as it was). */
export type GlassMenuSelectEvent = CustomEvent<MenuSelection>

type ItemProps = {
  /** The item's value, told in the select event (`event.detail.value`). */
  value?: string | undefined
  /** It cannot be chosen or focused by the arrows. */
  disabled?: boolean | undefined
  /** It is chosen. */
  onSelect?: ((event: GlassMenuSelectEvent) => void) | undefined
} & Omit<ComponentProps<'button'>, 'value' | 'disabled' | 'onSelect'>

/** The button of an item, which says when it is pressed for as long as it is mounted. */
function Row(props: { given: ItemProps; onPick: (event: GlassMenuSelectEvent) => void }): JSX.Element {
  const [local, rest] = splitProps(mergeProps({ type: 'button' } as const, props.given), [
    'value',
    'disabled',
    'onSelect',
    'ref',
  ])
  let element: HTMLButtonElement | undefined
  onMount(() => {
    if (element === undefined) return
    onCleanup(
      listenSelect(
        element,
        (event) => {
          props.onPick(event)
        },
        true,
      ),
    )
  })
  return (
    <button
      data-value={local.value}
      data-disabled={local.disabled === true ? '' : undefined}
      aria-disabled={local.disabled === true ? true : undefined}
      {...rest}
      ref={(node) => {
        element = node
        give(local.ref, node)
      }}
    />
  )
}

/** An item that is checked or chosen: its state is its owner's, so the core is told to leave the attribute alone. */
function Choice(props: {
  given: ItemProps
  /** What the glass package knows it by. */
  mark: { 'data-glass-menu-checkbox-item': '' } | { 'data-glass-menu-radio-item': '' }
  checked: boolean
  choose: (event: GlassMenuSelectEvent) => void
}): JSX.Element {
  const menu = useMenu()
  const marks = {
    get 'data-state'() {
      return props.checked ? 'checked' : 'unchecked'
    },
    get 'aria-checked'() {
      return props.checked
    },
  }
  return (
    <Row
      given={mergeProps(props.mark, marks, props.given)}
      onPick={(event) => {
        props.given.onSelect?.(event)
        const answered = event.defaultPrevented
        event.preventDefault()
        if (answered) return
        props.choose(event)
        // The core closes the menu only for a choice it handled itself.
        const { target } = event
        if (target instanceof HTMLElement && Object.hasOwn(target.dataset, 'closeOnSelect'))
          menu.dismiss({ reason: 'close' })
      }}
    />
  )
}

export type GlassMenuItemProps = ItemProps & {
  /** Painted red: an action that cannot be taken back. */
  destructive?: boolean | undefined
}

/** An action. Pressed (click, Enter, Space) it says so (`onSelect`) and the menu closes. */
export function GlassMenuItem(props: GlassMenuItemProps): JSX.Element {
  const [local, rest] = splitProps(props, ['destructive'])
  const marks = {
    'data-glass-menu-item': '',
    get 'data-destructive'() {
      return local.destructive === true ? '' : undefined
    },
  }
  return <Row given={mergeProps(marks, rest)} onPick={(event) => rest.onSelect?.(event)} />
}

export type GlassMenuCheckboxItemProps = ItemProps & {
  /** Whether it is checked, for an item its owner keeps (with `onCheckedChange`). */
  checked?: boolean | undefined
  /** Whether it starts checked, for one of its own. */
  defaultChecked?: boolean | undefined
  onCheckedChange?: ((checked: boolean) => void) | undefined
}

/** A choice that is on or off. Pressed it flips and the menu stays open (`preventDefault()` in `onSelect` leaves it). */
export function GlassMenuCheckboxItem(props: GlassMenuCheckboxItemProps): JSX.Element {
  const [local, rest] = splitProps(props, ['checked', 'defaultChecked', 'onCheckedChange'])
  const [own, setOwn] = createSignal(untrack(() => local.defaultChecked === true))
  return (
    <Choice
      given={rest}
      mark={{ 'data-glass-menu-checkbox-item': '' }}
      checked={local.checked ?? own()}
      choose={({ detail: { checked } }) => {
        if (local.checked === undefined) setOwn(checked)
        local.onCheckedChange?.(checked)
      }}
    />
  )
}

export type GlassMenuRadioGroupProps = {
  /** The chosen value, for a group its owner keeps (with `onValueChange`). */
  value?: string | undefined
  /** The value it starts with, for one of its own. */
  defaultValue?: string | undefined
  onValueChange?: ((value: string) => void) | undefined
} & ComponentProps<'div'>

/** Radio items of which one is chosen. */
export function GlassMenuRadioGroup(props: GlassMenuRadioGroupProps): JSX.Element {
  const [local, rest] = splitProps(props, ['value', 'defaultValue', 'onValueChange'])
  const [own, setOwn] = createSignal(untrack(() => local.defaultValue))
  return (
    <RadioContext.Provider
      value={{
        value: () => local.value ?? own(),
        change: (next) => {
          if (local.value === undefined) setOwn(next)
          local.onValueChange?.(next)
        },
      }}
    >
      <div data-glass-menu-radio-group="" {...rest} />
    </RadioContext.Provider>
  )
}

export type GlassMenuRadioItemProps = Omit<ItemProps, 'value'> & {
  /** What the group's value is when this one is chosen. */
  value: string
}

/** One choice of a radio group: pressed it is the group's value, and the menu stays open. */
export function GlassMenuRadioItem(props: GlassMenuRadioItemProps): JSX.Element {
  const group = useContext(RadioContext)
  if (group === undefined) throw new Error('A GlassMenuRadioItem must be inside a GlassMenuRadioGroup.')
  return (
    <Choice
      given={props}
      mark={{ 'data-glass-menu-radio-item': '' }}
      checked={group.value() === props.value}
      choose={() => {
        group.change(props.value)
      }}
    />
  )
}

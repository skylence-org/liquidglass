import { listenSelect, type MenuSelection } from '@skylence-ai/liquidglass'
import {
  computed,
  defineComponent,
  h,
  inject,
  onBeforeUnmount,
  onMounted,
  provide,
  shallowRef,
  type ShallowRef,
} from 'vue'

import { RADIO, useMenu, type Menu } from './menu-context.ts'
import { carries, optional, type PropsOf } from './props.ts'

/** What a press on an item says; `preventDefault()` keeps the menu open (and a checkbox or a radio as it was). */
export type GlassMenuSelectEvent = CustomEvent<MenuSelection>

const itemProps = {
  /** The item's value, told in the select event (`event.detail.value`). */
  value: optional<string>(String),
  /** It cannot be chosen or focused by the arrows. */
  disabled: Boolean,
}

/** Hears the presses on the element it returns a ref for, while that is mounted. */
function useSelect(handle: (event: GlassMenuSelectEvent) => void): ShallowRef<HTMLButtonElement | null> {
  const element = shallowRef<HTMLButtonElement | null>(null)
  let off: (() => void) | undefined
  onMounted(() => {
    if (element.value !== null) off = listenSelect(element.value, handle, true)
  })
  onBeforeUnmount(() => off?.())
  return element
}

/**
 * Hears the presses on an item that is checked or chosen. Its state is its owner's, so the core is told to leave the
 * attribute alone, and the menu closes here when the item asks for it with `data-close-on-select`.
 */
function useChoice(
  menu: Menu,
  tell: (event: GlassMenuSelectEvent) => void,
  choose: (event: GlassMenuSelectEvent) => void,
): ShallowRef<HTMLButtonElement | null> {
  return useSelect((event) => {
    tell(event)
    const answered = event.defaultPrevented
    event.preventDefault()
    if (answered) return
    choose(event)
    const { target } = event
    if (target instanceof HTMLElement && 'closeOnSelect' in target.dataset) menu.dismiss({ reason: 'close' })
  })
}

/** What an item that is checked or chosen has on its button. */
const marks = (checked: boolean, { value, disabled }: { value: string | undefined; disabled: boolean }) => ({
  'data-value': value,
  'data-disabled': disabled ? '' : undefined,
  'data-state': checked ? 'checked' : 'unchecked',
  'aria-checked': checked,
  'aria-disabled': disabled ? true : undefined,
  type: 'button',
})

/** An action. Pressed (click, Enter, Space) it says so (`select`) and the menu closes. */
export const GlassMenuItem = defineComponent({
  name: 'GlassMenuItem',
  props: {
    ...itemProps,
    /** Painted red: an action that cannot be taken back. */
    destructive: Boolean,
  },
  // It is chosen.
  emits: { select: carries<GlassMenuSelectEvent>() },
  setup(props, { emit, slots }) {
    const element = useSelect((event) => {
      emit('select', event)
    })
    return () =>
      h(
        'button',
        {
          'data-glass-menu-item': '',
          'data-value': props.value,
          'data-disabled': props.disabled ? '' : undefined,
          'data-destructive': props.destructive ? '' : undefined,
          'aria-disabled': props.disabled ? true : undefined,
          type: 'button',
          ref: element,
        },
        slots['default']?.(),
      )
  },
})

export type GlassMenuItemProps = PropsOf<typeof GlassMenuItem>

/** A choice that is on or off. Pressed it flips and the menu stays open (`preventDefault()` in `select` leaves it). */
export const GlassMenuCheckboxItem = defineComponent({
  name: 'GlassMenuCheckboxItem',
  props: {
    ...itemProps,
    /** Whether it is checked, for an item its owner keeps (`v-model:checked`, or with `checkedChange`). */
    checked: optional<boolean>(Boolean),
    /** Whether it starts checked, for one of its own. */
    defaultChecked: Boolean,
  },
  emits: {
    select: carries<GlassMenuSelectEvent>(),
    'update:checked': carries<boolean>(),
    checkedChange: carries<boolean>(),
  },
  setup(props, { emit, slots }) {
    const own = shallowRef(props.defaultChecked)
    const element = useChoice(
      useMenu(),
      (event) => {
        emit('select', event)
      },
      ({ detail: { checked } }) => {
        if (props.checked === undefined) own.value = checked
        emit('update:checked', checked)
        emit('checkedChange', checked)
      },
    )
    return () =>
      h(
        'button',
        { 'data-glass-menu-checkbox-item': '', ...marks(props.checked ?? own.value, props), ref: element },
        slots['default']?.(),
      )
  },
})

export type GlassMenuCheckboxItemProps = PropsOf<typeof GlassMenuCheckboxItem>

/** Radio items of which one is chosen. */
export const GlassMenuRadioGroup = defineComponent({
  name: 'GlassMenuRadioGroup',
  props: {
    /** The chosen value, for a group its owner keeps (`v-model:value`, or with `valueChange`). */
    value: optional<string>(String),
    /** The value it starts with, for one of its own. */
    defaultValue: optional<string>(String),
  },
  emits: { 'update:value': carries<string>(), valueChange: carries<string>() },
  setup(props, { emit, slots }) {
    const own = shallowRef(props.defaultValue)
    provide(RADIO, {
      value: computed(() => props.value ?? own.value),
      change: (next) => {
        if (props.value === undefined) own.value = next
        emit('update:value', next)
        emit('valueChange', next)
      },
    })
    return () => h('div', { 'data-glass-menu-radio-group': '' }, slots['default']?.())
  },
})

export type GlassMenuRadioGroupProps = PropsOf<typeof GlassMenuRadioGroup>

/** One choice of a radio group: pressed it is the group's value, and the menu stays open. */
export const GlassMenuRadioItem = defineComponent({
  name: 'GlassMenuRadioItem',
  props: {
    /** What the group's value is when this one is chosen. */
    value: { type: String, required: true },
    disabled: itemProps.disabled,
  },
  emits: { select: carries<GlassMenuSelectEvent>() },
  setup(props, { emit, slots }) {
    const group = inject(RADIO, null)
    if (group === null) throw new Error('A GlassMenuRadioItem must be inside a GlassMenuRadioGroup.')
    const element = useChoice(
      useMenu(),
      (event) => {
        emit('select', event)
      },
      () => {
        group.change(props.value)
      },
    )
    return () =>
      h(
        'button',
        { 'data-glass-menu-radio-item': '', ...marks(group.value.value === props.value, props), ref: element },
        slots['default']?.(),
      )
  },
})

export type GlassMenuRadioItemProps = PropsOf<typeof GlassMenuRadioItem>

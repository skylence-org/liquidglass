import { SEARCH } from '@skylence-ai/liquidglass'
import { h, type ComputedRef, type VNode } from 'vue'

import type { SearchMotion } from './search-motion.ts'
import { chips, lens, line, Placeholder, type Icon } from './search-parts.ts'
import type { SearchState } from './search-state.ts'

/** What a search field draws itself from. */
export type Field = {
  s: SearchState
  m: SearchMotion
  props: { label: string; name?: string | undefined; placeholder?: string | undefined; disabled: boolean }
  quick: ComputedRef<boolean>
  listId: string
  optionId: (key: string) => string
  /** The text it was rendered with first: an owner's is written into the input from there on, and the attribute with it. */
  first: string
  /** The user typed. */
  changed: () => void
  icon: Icon
  empty: () => VNode[] | string
}

/** The field's own row: the lens, a chosen layer, the text and what it completes to, and the best match's icon. (What is not there is null, so the input keeps its place, and the focus.) */
export function fieldRow(field: Field): VNode {
  const { s, m, quick, icon, props } = field
  const { value: query } = s.query
  const { value: chosen } = s.chosen
  const { value: current } = s.current
  const { value: open } = s.open
  const { value: completion } = s.completion
  const { value: apart } = m.apart
  const time = quick.value ? { on: 250, back: 200 } : { on: SEARCH.rowMs, back: SEARCH.rowBackMs }
  return h(
    'div',
    {
      'data-glass-row': '',
      style: {
        paddingInlineEnd: `${apart ? m.room.value + 8 : 14}px`,
        transitionDuration: `${apart ? time.on : time.back}ms`,
      },
    },
    [
      lens(),
      chosen === null
        ? null
        : h(
            'button',
            {
              type: 'button',
              'data-glass-chosen': '',
              'aria-label': chosen.label,
              'aria-pressed': 'true',
              disabled: props.disabled,
              onClick: () => {
                s.pick(null)
              },
            },
            [...icon({ layer: chosen }), chosen.label],
          ),
      h('div', { 'data-glass-room': '' }, [
        h('input', {
          ref: s.input,
          type: 'text',
          role: 'combobox',
          'aria-label': props.label,
          'aria-expanded': open,
          'aria-controls': field.listId,
          'aria-autocomplete': 'list',
          'aria-activedescendant': open && current !== undefined ? field.optionId(current.key) : undefined,
          'aria-busy': s.loading.value ? 'true' : undefined,
          name: props.name,
          // An owner's text is written into the input from here on (useControlled), and the attribute with it.
          '^value': field.first,
          disabled: props.disabled,
          placeholder: props.placeholder,
          autocomplete: 'off',
          autocorrect: 'off',
          spellcheck: 'false',
          enterkeyhint: 'search',
          onInput: () => {
            field.changed()
          },
          onKeydown: s.onKeydown,
        }),
        props.placeholder === undefined ? null : h(Placeholder, { text: props.placeholder, hidden: query !== '' }),
        completion !== '' && current !== undefined
          ? h('span', { 'aria-hidden': 'true', 'data-glass-completion': '' }, [
              h('span', { 'data-glass-typed': '' }, query),
              h('span', { 'data-glass-rest': '' }, completion),
              h('span', { 'data-glass-from': '' }, current.layer.label),
            ])
          : null,
      ]),
      // The best match's icon, at the field's end once the field has it back.
      open && current !== undefined && !m.melting.value
        ? h(
            'span',
            { key: current.key, 'aria-hidden': 'true', 'data-glass-best': '' },
            icon({ layer: current.layer, item: current.item }),
          )
        : null,
    ],
  )
}

/** The results under the field: a rule, the chips, the listbox, what it keeps while it shuts, and the empty message. */
export function results(field: Field): VNode {
  const { s, m, icon, props } = field
  const { value: open } = s.open
  const { value: rows } = s.rows
  const { value: current } = s.current
  const { value: leaving } = m.leaving
  const { value: shown } = m.shown
  return h('div', { ref: m.body, 'data-glass-body': '' }, [
    open || leaving
      ? h('div', { 'aria-hidden': 'true', 'data-glass-rule': '', 'data-glass-fading': open ? undefined : '' })
      : null,
    open || leaving ? chips(shown.chips, { open, icon, pick: s.pick }) : null,
    h(
      'div',
      {
        role: 'listbox',
        id: field.listId,
        'aria-label': props.label,
        'data-glass-list': '',
        'data-filled': open && rows.length > 0 ? '' : undefined,
      },
      (open ? rows : []).map((found) => {
        const off = found.item.disabled === true
        const marked = found.key === current?.key
        return h(
          'div',
          {
            key: found.key,
            role: 'option',
            id: field.optionId(found.key),
            'aria-selected': marked,
            'aria-disabled': off ? 'true' : undefined,
            'data-glass-item': '',
            'data-highlighted': marked ? '' : undefined,
            'data-disabled': off ? '' : undefined,
            onPointermove: () => {
              if (!marked && !off) s.mark.value = found.key
            },
            onClick: () => {
              s.act(found)
            },
          },
          line(found, shown.root, icon),
        )
      }),
    ),
    // Shut over: the same rows as a picture, out of the keyboard's and the reader's way.
    leaving && shown.rows.length > 0
      ? h(
          'div',
          { 'aria-hidden': 'true', 'data-glass-list': '', 'data-filled': '', 'data-glass-leaving': '' },
          shown.rows.map((found, i) =>
            h(
              'div',
              { key: found.key, 'data-glass-item': '', 'data-highlighted': i === 0 ? '' : undefined },
              line(found, shown.root, icon),
            ),
          ),
        )
      : null,
    open && !s.loading.value && rows.length === 0 ? h('div', { 'data-glass-empty': '' }, field.empty()) : null,
  ])
}

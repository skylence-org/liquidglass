import { SEARCH } from '@skylence-ai/liquidglass'
import { createMemo, Show, untrack, type JSX } from 'solid-js'
import { Dynamic } from 'solid-js/web'

import { keep } from './field.ts'
import { Keyed } from './keyed.tsx'
import type { SearchMotion } from './search-motion.ts'
import { Chips, Lens, Line, Placeholder } from './search-parts.tsx'
import type { SearchState } from './search-state.ts'

/** What the parts of a search field draw themselves from. */
type Parts = { s: SearchState; m: SearchMotion; label: string; listId: string; optionId: (key: string) => string }

/** The field's own row: the lens, a chosen layer, the text and what it completes to, and the best match's icon. */
export function FieldRow(
  props: Parts & {
    quick: boolean
    name: string | undefined
    disabled: boolean
    placeholder: string | undefined
    /** Given the input as it is made. */
    input: (node: HTMLInputElement) => void
  },
): JSX.Element {
  const { s, m } = props
  let input: HTMLInputElement | undefined
  const settle = keep(() => input, s.query)
  const time = (): number => {
    const { on, back } = props.quick ? { on: 250, back: 200 } : { on: SEARCH.rowMs, back: SEARCH.rowBackMs }
    return m.apart() ? on : back
  }
  // The best match's icon, at the field's end once the field has it back. Another match is another icon, which comes in anew.
  const best = createMemo(() => (s.open() && !m.melting() ? s.current() : undefined), undefined, {
    equals: (a, b) => a?.key === b?.key,
  })
  return (
    <div
      data-glass-row=""
      style={{
        'padding-inline-end': `${m.apart() ? m.room() + 8 : 14}px`,
        'transition-duration': `${time()}ms`,
      }}
    >
      <Lens />
      <Show when={s.chosen()}>
        {(chosen) => (
          <button
            type="button"
            data-glass-chosen=""
            aria-label={chosen().label}
            aria-pressed="true"
            disabled={props.disabled}
            onClick={() => {
              s.pick(null)
            }}
          >
            <Dynamic component={chosen().icon} />
            {chosen().label}
          </button>
        )}
      </Show>
      <div data-glass-room="">
        <input
          ref={(node) => {
            input = node
            props.input(node)
          }}
          type="text"
          role="combobox"
          aria-label={props.label}
          aria-expanded={s.open()}
          aria-controls={props.listId}
          aria-autocomplete="list"
          aria-activedescendant={
            s.open() && s.current() !== undefined ? props.optionId(s.current()?.key ?? '') : undefined
          }
          aria-busy={s.loading() ? 'true' : undefined}
          name={props.name}
          // The attribute is the text it starts with: from here on the state's is written into the input, and it with it.
          {...{ 'attr:value': untrack(s.query) }}
          disabled={props.disabled}
          placeholder={props.placeholder}
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="search"
          onInput={(event) => {
            s.setQuery(event.currentTarget.value)
            settle()
          }}
          onKeyDown={s.onKeyDown}
        />
        <Show when={props.placeholder}>{(text) => <Placeholder text={text()} hidden={s.query() !== ''} />}</Show>
        <Show when={s.completion() !== '' && s.current()}>
          {(current) => (
            <span aria-hidden="true" data-glass-completion="">
              <span data-glass-typed="">{s.query()}</span>
              <span data-glass-rest="">{s.completion()}</span>
              <span data-glass-from="">{current().layer.label}</span>
            </span>
          )}
        </Show>
      </div>
      <Show when={best()} keyed>
        {(row) => (
          <span aria-hidden="true" data-glass-best="">
            <Dynamic component={row.item.icon ?? row.layer.icon} />
          </span>
        )}
      </Show>
    </div>
  )
}

/** The results under the field: a rule, the chips, the listbox, what it keeps while it shuts, and the empty message. */
export function Results(props: Parts & { empty: JSX.Element; body: (node: HTMLDivElement) => void }): JSX.Element {
  const { s, m } = props
  return (
    <div
      ref={(node) => {
        props.body(node)
      }}
      data-glass-body=""
    >
      <Show when={s.open() || m.leaving()}>
        <div aria-hidden="true" data-glass-rule="" data-glass-fading={s.open() ? undefined : ''} />
        <Chips layers={m.shown().chips} open={s.open()} onPick={s.pick} />
      </Show>
      <div
        role="listbox"
        id={props.listId}
        aria-label={props.label}
        data-glass-list=""
        data-filled={s.open() && s.rows().length > 0 ? '' : undefined}
      >
        <Keyed each={s.open() ? s.rows() : []} by={(row) => row.key}>
          {(row) => {
            const off = (): boolean => row().item.disabled === true
            const marked = createMemo(() => row().key === s.current()?.key)
            return (
              <div
                role="option"
                id={props.optionId(row().key)}
                aria-selected={marked()}
                aria-disabled={off() ? true : undefined}
                data-glass-item=""
                data-highlighted={marked() ? '' : undefined}
                data-disabled={off() ? '' : undefined}
                onPointerMove={() => {
                  if (!marked() && !off()) s.setMark(row().key)
                }}
                onClick={() => {
                  s.act(row())
                }}
              >
                <Line row={row()} named={m.shown().root} />
              </div>
            )
          }}
        </Keyed>
      </div>
      {/* Shut over: the same rows as a picture, out of the keyboard's and the reader's way. */}
      <Show when={m.leaving() && m.shown().rows.length > 0}>
        <div aria-hidden="true" data-glass-list="" data-filled="" data-glass-leaving="">
          <Keyed each={m.shown().rows} by={(row) => row.key}>
            {(row, index) => (
              <div data-glass-item="" data-highlighted={index() === 0 ? '' : undefined}>
                <Line row={row()} named={m.shown().root} />
              </div>
            )}
          </Keyed>
        </div>
      </Show>
      <Show when={s.open() && !s.loading() && s.rows().length === 0}>
        <div data-glass-empty="">{props.empty}</div>
      </Show>
    </div>
  )
}

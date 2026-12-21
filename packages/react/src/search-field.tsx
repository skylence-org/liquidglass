import { SEARCH } from '@skylence-ai/liquidglass'
import type { ReactElement, ReactNode } from 'react'

import type { SearchMotion } from './search-motion.ts'
import { Chips, Lens, Line, Placeholder } from './search-parts.tsx'
import type { SearchState } from './search-state.ts'

/** The field's own row: the lens, a chosen layer, the text and what it completes to, and the best match's icon. */
export function FieldRow({
  s,
  m,
  label,
  listId,
  optionId,
  name,
  disabled,
  placeholder,
}: {
  s: SearchState
  m: SearchMotion
  label: string
  listId: string
  optionId: (key: string) => string
  name: string | undefined
  disabled: boolean
  placeholder: string | undefined
}): ReactElement {
  const { chosen, current, query, open, completion } = s
  const time = m.quick ? { on: 250, back: 200 } : { on: SEARCH.rowMs, back: SEARCH.rowBackMs }
  return (
    <div
      data-glass-row=""
      style={{ paddingInlineEnd: m.apart ? m.room + 8 : 14, transitionDuration: `${m.apart ? time.on : time.back}ms` }}
    >
      <Lens />
      {chosen !== null && (
        <button
          type="button"
          data-glass-chosen=""
          aria-label={chosen.label}
          aria-pressed="true"
          disabled={disabled}
          onClick={() => {
            s.pick(null)
          }}
        >
          {chosen.icon}
          {chosen.label}
        </button>
      )}
      <div data-glass-room="">
        <input
          ref={s.input}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && current !== undefined ? optionId(current.key) : undefined}
          aria-busy={s.loading || undefined}
          name={name}
          value={query}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(e) => {
            s.setQuery(e.currentTarget.value)
          }}
          onKeyDown={s.onKeyDown}
        />
        {placeholder !== undefined && <Placeholder text={placeholder} hidden={query !== ''} />}
        {completion !== '' && current !== undefined && (
          <span aria-hidden data-glass-completion="">
            <span data-glass-typed="">{query}</span>
            <span data-glass-rest="">{completion}</span>
            <span data-glass-from="">{current.layer.label}</span>
          </span>
        )}
      </div>
      {/* The best match's icon, at the field's end once the field has it back. */}
      {open && current !== undefined && !m.melting && (
        <span key={current.key} aria-hidden data-glass-best="">
          {current.item.icon ?? current.layer.icon}
        </span>
      )}
    </div>
  )
}

/** The results under the field: a rule, the chips, the listbox, what it keeps while it shuts, and the empty message. */
export function Results({
  s,
  m,
  label,
  listId,
  optionId,
  empty,
}: {
  s: SearchState
  m: SearchMotion
  label: string
  listId: string
  optionId: (key: string) => string
  empty: ReactNode
}): ReactElement {
  const { open, rows, current, loading } = s
  const { leaving, shown } = m
  return (
    <div ref={m.body} data-glass-body="">
      {(open || leaving) && <div aria-hidden data-glass-rule="" data-glass-fading={open ? undefined : ''} />}
      {(open || leaving) && <Chips layers={shown.chips} open={open} onPick={s.pick} />}
      <div
        role="listbox"
        id={listId}
        aria-label={label}
        data-glass-list=""
        data-filled={open && rows.length > 0 ? '' : undefined}
      >
        {open &&
          rows.map((row) => (
            <div
              key={row.key}
              role="option"
              id={optionId(row.key)}
              aria-selected={row === current}
              aria-disabled={row.item.disabled === true ? true : undefined}
              data-glass-item=""
              data-highlighted={row === current ? '' : undefined}
              data-disabled={row.item.disabled === true ? '' : undefined}
              onPointerMove={() => {
                if (row !== current && row.item.disabled !== true) s.setMark(row.key)
              }}
              onClick={() => {
                s.act(row)
              }}
            >
              <Line row={row} named={shown.root} />
            </div>
          ))}
      </div>
      {/* Shut over: the same rows as a picture, out of the keyboard's and the reader's way. */}
      {leaving && shown.rows.length > 0 && (
        <div aria-hidden data-glass-list="" data-filled="" data-glass-leaving="">
          {shown.rows.map((row, i) => (
            <div key={row.key} data-glass-item="" data-highlighted={i === 0 ? '' : undefined}>
              <Line row={row} named={shown.root} />
            </div>
          ))}
        </div>
      )}
      {open && !loading && rows.length === 0 && <div data-glass-empty="">{empty}</div>}
    </div>
  )
}

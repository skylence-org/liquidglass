import { createMemo, createUniqueId, Show, splitProps, useContext, type ComponentProps, type JSX } from 'solid-js'

import { ItemContext, RootContext } from './accordion-context.ts'

export type GlassAccordionListProps = ComponentProps<'div'>

/** The pills, one under the other, each as wide as its own label. (The tiles need no list.) */
export function GlassAccordionList(props: GlassAccordionListProps): JSX.Element {
  return <div role="list" data-glass-accordion-list="" {...props} />
}

export type GlassAccordionItemProps = ComponentProps<'div'> & {
  /** Names the item in the accordion's `value`. Without one it gets an id of its own, so the steps still reach it. */
  value?: string | undefined
  /** Its trigger cannot be pressed and the keys skip it. */
  disabled?: boolean | undefined
}

/** One item: a trigger and the content it opens. */
export function GlassAccordionItem(props: GlassAccordionItemProps): JSX.Element {
  const [local, rest] = splitProps(props, ['value', 'disabled', 'children'])
  const accordion = useContext(RootContext)
  const id = `glass-accordion-${createUniqueId()}`
  const name = (): string => local.value ?? id
  const open = createMemo(() => accordion?.value().includes(name()) === true)
  const pills = (): boolean => accordion?.variant() !== 'tiles'
  return (
    <ItemContext.Provider
      value={{ open, disabled: () => local.disabled === true, trigger: `${id}-trigger`, panel: `${id}-panel` }}
    >
      <div
        role={pills() ? 'listitem' : undefined}
        data-glass-accordion-item=""
        data-value={name()}
        data-open={open() ? '' : undefined}
        data-closed={open() ? undefined : ''}
        data-disabled={local.disabled === true ? '' : undefined}
        {...rest}
      >
        {/* What a pill shows is cut to its shape while it grows. (Not the pill itself: its glass reaches past its edge.) */}
        <Show when={pills()} fallback={local.children}>
          <div data-glass-accordion-clip="">{local.children}</div>
        </Show>
      </div>
    </ItemContext.Provider>
  )
}

export type GlassAccordionTriggerProps = ComponentProps<'button'>

/**
 * The label: a button in a heading (an `h3`) that opens its item. A pill's carries a plus, and goes
 * while its card is open; a tile's carries an arrow that turns over, and closes the tile too.
 */
export function GlassAccordionTrigger(props: GlassAccordionTriggerProps): JSX.Element {
  const [local, rest] = splitProps(props, ['children'])
  const accordion = useContext(RootContext)
  const item = useContext(ItemContext)
  const tiles = (): boolean => accordion?.variant() === 'tiles'
  return (
    <h3 data-glass-accordion-heading="">
      <button
        type="button"
        id={item?.trigger}
        aria-controls={item?.panel}
        aria-expanded={item?.open() === true}
        disabled={item?.disabled() === true}
        data-glass-accordion-trigger=""
        {...rest}
      >
        <Show when={!tiles()}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            data-glass-accordion-icon=""
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M8 12h8M12 8v8" />
          </svg>
        </Show>
        {local.children}
        <Show when={tiles()}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            data-glass-accordion-chevron=""
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </Show>
      </button>
    </h3>
  )
}

export type GlassAccordionContentProps = ComponentProps<'div'>

/** The content. It is out of the page (and the tab order) while closed. A card takes focus as it opens. */
export function GlassAccordionContent(props: GlassAccordionContentProps): JSX.Element {
  const [local, rest] = splitProps(props, ['children'])
  const accordion = useContext(RootContext)
  const item = useContext(ItemContext)
  const open = (): boolean => item?.open() === true
  return (
    <div
      id={item?.panel}
      role="region"
      aria-labelledby={item?.trigger}
      tabindex={accordion?.variant() === 'tiles' ? undefined : -1}
      data-glass-accordion-panel=""
      data-open={open() ? '' : undefined}
      data-closed={open() ? undefined : ''}
      {...rest}
    >
      <div data-glass-accordion-content="">{local.children}</div>
    </div>
  )
}

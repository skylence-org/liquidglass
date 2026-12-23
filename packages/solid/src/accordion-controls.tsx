import { neighbourOf } from '@skylence-ai/liquidglass'
import { children, Show, splitProps, useContext, type JSX } from 'solid-js'

import { RootContext, type Root } from './accordion-context.ts'
import { GlassButton, type GlassButtonProps } from './button.tsx'
import { hear, outside, outsideKeys } from './field.ts'

/** The up, down and close buttons: the kit's glass button. `children` replaces the icon. */
export type GlassAccordionControlProps = Omit<GlassButtonProps, 'size' | 'icon' | 'iconPosition' | 'disabled'>

type Kind = {
  props: GlassAccordionControlProps
  label: string
  path: string
  /** Whether there is nowhere to go: the button is dimmed, and a press does nothing. */
  dimmed: (accordion: Root | undefined) => boolean
  press: (accordion: Root | undefined, button: HTMLButtonElement) => void
}

/** The span around a control shows it only while a card is open, and carries its place on the page: `class` and `style` go on it. */
function Control(kind: Kind): JSX.Element {
  const accordion = useContext(RootContext)
  const [look, local, rest] = splitProps(kind.props, outsideKeys, ['onClick', 'children'])
  // Resolved once: asking whether there is any would make it, and showing it would make it again.
  const own = children(() => local.children)
  const shown = (): boolean => (accordion?.value().length ?? 0) > 0
  const dimmed = (): boolean => kind.dimmed(accordion)
  return (
    <span data-glass-accordion-control="" data-shown={shown() ? '' : undefined} {...outside(look)}>
      <GlassButton
        aria-label={kind.label}
        // (Not `disabled`: a disabled button drops focus to the page when the last step reaches the end.)
        aria-disabled={dimmed() ? true : undefined}
        inert={!shown()}
        pull={false}
        {...rest}
        onClick={(event) => {
          // A press on a dimmed button is nobody's.
          if (dimmed()) return
          kind.press(accordion, event.currentTarget)
          hear(local.onClick, event)
        }}
      >
        <Show when={own() === undefined} fallback={own()}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d={kind.path} />
          </svg>
        </Show>
      </GlassButton>
    </span>
  )
}

/** Whether no item that can be opened lies `offset` from the open one. */
const ends =
  (offset: -1 | 1) =>
  (accordion: Root | undefined): boolean =>
    accordion === undefined || neighbourOf(accordion.entries(), accordion.value(), offset) === undefined

/** Opens the item above the open one, without closing the card. Dimmed when there is none. */
export function GlassAccordionPrevious(props: GlassAccordionControlProps): JSX.Element {
  return (
    <Control
      props={props}
      label="Previous"
      path="m18 15-6-6-6 6"
      dimmed={ends(-1)}
      press={(accordion) => accordion?.step(-1)}
    />
  )
}

/** Opens the item below the open one, without closing the card. Dimmed when there is none. */
export function GlassAccordionNext(props: GlassAccordionControlProps): JSX.Element {
  return (
    <Control
      props={props}
      label="Next"
      path="m6 9 6 6 6-6"
      dimmed={ends(1)}
      press={(accordion) => accordion?.step(1)}
    />
  )
}

/** Closes the open card, and focus returns to its pill. */
export function GlassAccordionClose(props: GlassAccordionControlProps): JSX.Element {
  return (
    <Control
      props={props}
      label="Close"
      path="M18 6 6 18M6 6l12 12"
      dimmed={() => false}
      press={(accordion, button) => {
        // (Safari does not focus a button it is pressed with: focus goes back to the pill from here.)
        button.focus({ preventScroll: true })
        accordion?.close()
      }}
    />
  )
}

import { neighbourOf } from '@skylence-ai/liquidglass'
import { useContext, type MouseEvent, type ReactElement } from 'react'

import { RootContext } from './accordion-context.ts'
import { GlassButton, type GlassButtonProps } from './button.tsx'

/** The up, down and close buttons: the kit's glass button. `children` replaces the icon. */
export type GlassAccordionControlProps = Omit<GlassButtonProps, 'size' | 'icon' | 'iconPosition' | 'disabled'>

type Shown = GlassAccordionControlProps & { shown: boolean; dimmed?: boolean; label: string; path: string }

/** The span around a control shows it only while a card is open, and carries its place on the page: `className` and `style` go on it. */
function Control({ shown, dimmed, onClick, children, label, path, className, style, ...props }: Shown): ReactElement {
  return (
    <span data-glass-accordion-control="" data-shown={shown ? '' : undefined} className={className} style={style}>
      <GlassButton
        aria-label={label}
        // (Not `disabled`: a disabled button drops focus to the page when the last step reaches the end.)
        aria-disabled={dimmed === true ? true : undefined}
        inert={!shown}
        pull={false}
        onClick={(event: MouseEvent<HTMLButtonElement>) => {
          if (dimmed !== true) onClick?.(event)
        }}
        {...props}
      >
        {children ?? (
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={path} />
          </svg>
        )}
      </GlassButton>
    </span>
  )
}

/** Opens the item above the open one, without closing the card. Dimmed when there is none. */
export function GlassAccordionPrevious({ onClick, ...props }: GlassAccordionControlProps): ReactElement {
  const accordion = useContext(RootContext)
  const to = accordion === null ? undefined : neighbourOf(accordion.entries, accordion.value, -1)
  return (
    <Control
      label="Previous"
      path="m18 15-6-6-6 6"
      shown={(accordion?.value.length ?? 0) > 0}
      dimmed={to === undefined}
      onClick={(event) => {
        accordion?.step(-1)
        onClick?.(event)
      }}
      {...props}
    />
  )
}

/** Opens the item below the open one, without closing the card. Dimmed when there is none. */
export function GlassAccordionNext({ onClick, ...props }: GlassAccordionControlProps): ReactElement {
  const accordion = useContext(RootContext)
  const to = accordion === null ? undefined : neighbourOf(accordion.entries, accordion.value, 1)
  return (
    <Control
      label="Next"
      path="m6 9 6 6 6-6"
      shown={(accordion?.value.length ?? 0) > 0}
      dimmed={to === undefined}
      onClick={(event) => {
        accordion?.step(1)
        onClick?.(event)
      }}
      {...props}
    />
  )
}

/** Closes the open card, and focus returns to its pill. */
export function GlassAccordionClose({ onClick, ...props }: GlassAccordionControlProps): ReactElement {
  const accordion = useContext(RootContext)
  return (
    <Control
      label="Close"
      path="M18 6 6 18M6 6l12 12"
      shown={(accordion?.value.length ?? 0) > 0}
      onClick={(event) => {
        // (Safari does not focus a button it is pressed with: focus goes back to the pill from here.)
        event.currentTarget.focus({ preventScroll: true })
        accordion?.close()
        onClick?.(event)
      }}
      {...props}
    />
  )
}

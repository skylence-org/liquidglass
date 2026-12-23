import { mergeProps, onCleanup, splitProps, type JSX, type ValidComponent } from 'solid-js'
import { Dynamic } from 'solid-js/web'

import { GlassButton, type GlassButtonProps } from './button.tsx'
import { give, hear } from './field.ts'

export type TriggerProps = GlassButtonProps & {
  /** What the trigger is instead of a GlassButton: an element's name (`as="button"`) or a component of your own, which passes its props on to a button. */
  as?: ValidComponent | undefined
}

/** The button that opens a popup, on the page as `given` says, with the popup's own `marks`. */
export function Trigger(props: {
  given: TriggerProps
  marks: JSX.ButtonHTMLAttributes<HTMLButtonElement>
  /** A press that the owner's own listener did not prevent, for a popup that does not hear it itself. */
  press?: (event: MouseEvent) => void
  /** The element the visitor presses, and that it has gone. */
  take: (element: HTMLElement) => void
  leave?: (element: HTMLElement) => void
}): JSX.Element {
  const [local, rest] = splitProps(mergeProps({ as: GlassButton }, props.given), ['as', 'onClick', 'ref'])
  return (
    <Dynamic
      component={local.as}
      {...props.marks}
      {...rest}
      onClick={(event: MouseEvent & { currentTarget: HTMLButtonElement; target: Element }) => {
        hear(local.onClick, event)
        if (!event.defaultPrevented) props.press?.(event)
      }}
      ref={(node: HTMLButtonElement) => {
        props.take(node)
        onCleanup(() => props.leave?.(node))
        give(local.ref, node)
      }}
    />
  )
}

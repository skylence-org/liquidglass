import { useCallback, useMemo, useState } from 'react'

/**
 * The open state of a popup that is controlled (`open`, changed from `onOpenChange`) or not (`defaultOpen`). `change`
 * is a request from the trigger or the owner; `dismiss` is the visitor's (Escape or Command-Period, a press outside), whose answer to
 * the core is `false` for a controlled popup, which its owner closes.
 */
export function useOpenState<Details>(props: {
  open: boolean | undefined
  defaultOpen: boolean
  onOpenChange: ((open: boolean, details: Details) => void) | undefined
}): {
  open: boolean
  change: (open: boolean, details: Details) => void
  dismiss: (details: Details) => false | undefined
} {
  const { open: openProp, defaultOpen, onOpenChange } = props
  const [state, setState] = useState(defaultOpen)
  const controlled = openProp !== undefined
  const change = useCallback(
    (next: boolean, details: Details): void => {
      if (!controlled) setState(next)
      onOpenChange?.(next, details)
    },
    [controlled, onOpenChange],
  )
  const dismiss = useCallback(
    (details: Details): false | undefined => {
      change(false, details)
      return controlled ? false : undefined
    },
    [change, controlled],
  )
  return useMemo(() => ({ open: openProp ?? state, change, dismiss }), [openProp, state, change, dismiss])
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

/**
 * The open state a popup keeps itself. When an `<Activity>` hides the page the popup is on, it shuts with it: it is
 * not open again when the page is back.
 */
export function useOwnOpen(defaultOpen: boolean): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(defaultOpen)
  const there = useRef(false)
  useEffect(() => {
    there.current = true
    return () => {
      there.current = false
      // (StrictMode takes effects off and puts them back at once: by the microtask the popup is there again.)
      queueMicrotask(() => {
        if (!there.current) setOpen(false)
      })
    }
  }, [])
  return [open, setOpen]
}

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
  const [state, setState] = useOwnOpen(defaultOpen)
  const controlled = openProp !== undefined
  const change = useCallback(
    (next: boolean, details: Details): void => {
      if (!controlled) setState(next)
      onOpenChange?.(next, details)
    },
    [controlled, onOpenChange, setState],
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

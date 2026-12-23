import {
  createToaster,
  type GlassToaster as Toaster,
  type GlassToasterOptions,
  type GlassToastOptions,
  type PromiseMessages,
  type ToastType,
} from '@skylence-ai/liquidglass'
import { useEffect, useRef, type ReactElement } from 'react'

import { sourceOf, type SourceBackdrop } from './use-glass.ts'

/** What a toaster takes: `createToaster`'s options, but where it stands is the `container` and the glass is yours to give. */
export type GlassToasterProps = Omit<GlassToasterOptions, 'container' | 'expanded' | 'backdrop'> & {
  /** The picture under the toasts, or a ref to it, for the webgl2 tier. */
  backdrop?: SourceBackdrop
  /** Whether the stack is an open list. Given, it is yours (controlled): it follows this and asks through `onExpandedChange`. */
  expanded?: boolean | undefined
  /** Whether it starts open (uncontrolled). */
  defaultExpanded?: boolean | undefined
  /** Where the stack goes in the document (default `document.body`). Read once, as the toaster mounts. */
  container?: HTMLElement | undefined
}

/** The core's options, with the picture a ref holds by now (read in an effect: React has committed). */
function pictured({ backdrop, ...options }: Omit<GlassToasterProps, 'container' | 'expanded'>): GlassToasterOptions {
  const source = sourceOf(backdrop)
  return { ...options, ...(source === undefined ? {} : { backdrop: source }) }
}

/** What was told before, as no longer said: the glass package goes back to its default for it. */
const unsaid = (before: object): Record<string, undefined> =>
  Object.fromEntries(Object.keys(before).map((name) => [name, undefined]))

/** The toasters on the page, newest last: `toast()` shows in the last one, and what was asked before any stood waits for it. */
const toasters: Toaster[] = []
const waiting: (() => void)[] = []

function current(): Toaster | undefined {
  return toasters.at(-1)
}

/** Runs now where a toaster stands, else when one mounts (a toast asked for before the first render is shown, not lost). */
function later(run: (toaster: Toaster) => void): void {
  const toaster = current()
  if (toaster !== undefined) run(toaster)
  // (On the server none ever will: what waited there would be held for as long as the server runs.)
  else if (typeof document !== 'undefined')
    waiting.push(() => {
      const ready = current()
      if (ready !== undefined) run(ready)
    })
}

/** Shows a toast in the page's toaster: a title, or the toast's options. Returns its id, once it is shown; before a toaster has mounted it waits for one. On the server it does nothing. */
function show(content: string | GlassToastOptions): string | undefined {
  const id = current()?.show(content)
  if (id === undefined)
    later((toaster) => {
      toaster.show(content)
    })
  return id
}

function typed(type: ToastType): (content: string | GlassToastOptions) => string | undefined {
  return (content) => show({ ...(typeof content === 'string' ? { title: content } : content), type })
}

/** The `toast` function: a title or options shows a toast, and its methods set the type, update, dismiss and follow a promise. */
export type ToastFunction = {
  (content: string | GlassToastOptions): string | undefined
  success(content: string | GlassToastOptions): string | undefined
  info(content: string | GlassToastOptions): string | undefined
  warning(content: string | GlassToastOptions): string | undefined
  error(content: string | GlassToastOptions): string | undefined
  loading(content: string | GlassToastOptions): string | undefined
  update(id: string, patch: Omit<GlassToastOptions, 'id'>): void
  dismiss(id?: string): void
  promise<T>(promise: Promise<T>, messages: PromiseMessages<T>): Promise<T>
}

/**
 * Shows a toast from anywhere, in the `<GlassToaster />` that is mounted (the last one, if there
 * are several). `toast('Saved')`, `toast.success('Saved')`. Returns the toast's id, or
 * `undefined` when no toaster is mounted yet: the toast then waits and is shown as one mounts.
 */
export const toast: ToastFunction = Object.assign(show, {
  success: typed('success'),
  info: typed('info'),
  warning: typed('warning'),
  error: typed('error'),
  loading: typed('loading'),
  update: (id: string, patch: Omit<GlassToastOptions, 'id'>): void => {
    later((toaster) => {
      toaster.update(id, patch)
    })
  },
  dismiss: (id?: string): void => {
    current()?.dismiss(id)
  },
  promise: <T,>(promise: Promise<T>, messages: PromiseMessages<T>): Promise<T> => {
    // (Before a toaster has mounted, its loading toast waits for one; the promise is the caller's either way.)
    later((toaster) => {
      void toaster.promise(promise, messages)
    })
    return promise
  },
})

/** The toaster of an unmount, kept until a mount that follows at once has had its chance to take it back. */
type Adrift = { made: Toaster; container: HTMLElement | undefined }

/**
 * StrictMode unmounts a component and mounts it again at once, in the same task. The toaster of the
 * first mount stays for the second, and with it the toasts that effects asked for in between (they
 * were shown in the first, and destroyed with it).
 */
function stand(adrift: { current: Adrift | null }, container: HTMLElement | undefined, make: () => Toaster): Toaster {
  const back = adrift.current
  adrift.current = null
  if (back !== null && back.container === container) return back.made
  back?.made.destroy()
  return make()
}

/** Leaves a toaster adrift: away with the end of this task unless a mount takes it back. A toast asked for in between waits for a toaster. */
function drift(adrift: { current: Adrift | null }, left: Adrift): void {
  adrift.current = left
  queueMicrotask(() => {
    if (adrift.current !== left) return
    adrift.current = null
    left.made.destroy()
  })
}

/**
 * A stack of glass toasts at one corner or edge of the screen. Mount it once, near the root of the
 * app; `toast()` then shows a toast from anywhere. It renders nothing itself: the stack stands in
 * the top layer (`container`, `document.body` by default). A toast is card glass over whatever
 * lies behind it: the css tier, or webgl2 where you pass a `backdrop`. Its look before the glass
 * draws, and where it cannot, comes from `glass.css` (`data-glass-toast`). The stack opens into a
 * list when it is pressed or focused (`expanded` makes it yours), timers wait while the pointer or
 * the focus is on it, a toast is swiped away towards its edge, and each is a live region (`status`,
 * or `alert` for an error or a warning). `labels` puts the words in the page's language.
 */
export function GlassToaster({
  expanded,
  defaultExpanded,
  container,
  ...options
}: GlassToasterProps): ReactElement | null {
  const toaster = useRef<Toaster | null>(null)
  const adrift = useRef<Adrift | null>(null)
  // What the stack is told as it changes, kept where the one toaster of this mount can read it.
  const latest = useRef({ options, expanded })
  latest.current = { options, expanded }
  useEffect(() => {
    const made = stand(adrift, container, () => {
      const created = createToaster({
        ...pictured(latest.current.options),
        ...(container === undefined ? {} : { container }),
        ...(latest.current.expanded === undefined ? {} : { expanded: latest.current.expanded }),
        onExpandedChange: (open) => {
          latest.current.options.onExpandedChange?.(open)
        },
      })
      if (defaultExpanded === true && latest.current.expanded === undefined) created.setExpanded(true)
      return created
    })
    toaster.current = made
    toasters.push(made)
    for (const ready of waiting.splice(0)) ready()
    return () => {
      toasters.splice(toasters.indexOf(made), 1)
      toaster.current = null
      drift(adrift, { made, container })
    }
    // (Once per mount: a change of the other props reaches the toaster below, and the toasts stay.)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [container])
  const told = useRef<GlassToasterOptions>({})
  useEffect(() => {
    const now = { ...pictured(options), ...(expanded === undefined ? {} : { expanded }) }
    toaster.current?.configure({ ...unsaid(told.current), ...now })
    told.current = now
  })
  return null
}

import {
  createToaster,
  type GlassToaster as Toaster,
  type GlassToasterOptions,
  type GlassToastOptions,
  type PromiseMessages,
  type ToastType,
} from '@skylence-ai/liquidglass'
import { createEffect, createMemo, on, splitProps, untrack, type JSX } from 'solid-js'

import { given, same, useMade } from './made.ts'
import { sourceOf, type SourceBackdrop } from './use-glass.ts'

/** What a toaster takes: `createToaster`'s options. */
export type GlassToasterProps = {
  [K in Exclude<keyof GlassToasterOptions, 'backdrop'>]?: GlassToasterOptions[K] | undefined
} & {
  /** Whether it starts open, for a stack of its own. */
  defaultExpanded?: boolean | undefined
  /** The picture under the toasts (webgl2 tier): an image or canvas, or a function that returns it. */
  backdrop?: SourceBackdrop
}

/** What was told before, as no longer said: the glass package goes back to its default for it. */
const unsaid = (before: object): Record<string, undefined> =>
  Object.fromEntries(Object.keys(before).map((name) => [name, undefined]))

/** The toasters on the page, newest last: `toast()` shows in the last one, and what was asked before any stood waits for it. */
const toasters: Toaster[] = []
const waiting: ((toaster: Toaster) => void)[] = []

/** Runs now where a toaster stands, else when one mounts (a toast asked for before the first render is shown, not lost). */
function later(run: (toaster: Toaster) => void): void {
  const toaster = toasters.at(-1)
  if (toaster !== undefined) run(toaster)
  // (On the server none ever will: what waited there would be held for as long as the server runs.)
  else if (typeof document !== 'undefined') waiting.push(run)
}

/** Shows a toast in the page's toaster: a title, or the toast's options. Returns its id, once it is shown; before a toaster has mounted it waits for one. On the server it does nothing. */
function show(content: string | GlassToastOptions): string | undefined {
  let id: string | undefined
  later((toaster) => {
    id = toaster.show(content)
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
    toasters.at(-1)?.dismiss(id)
  },
  promise: <T>(promise: Promise<T>, messages: PromiseMessages<T>): Promise<T> => {
    // (Before a toaster has mounted, its loading toast waits for one; the promise is the caller's either way.)
    later((toaster) => {
      void toaster.promise(promise, messages)
    })
    return promise
  },
})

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
export function GlassToaster(props: GlassToasterProps): JSX.Element {
  const [local, options] = splitProps(props, ['container', 'defaultExpanded', 'backdrop', 'onExpandedChange'])
  const settings = createMemo(() => given({ ...options, backdrop: sourceOf(local.backdrop) }), undefined, {
    equals: same,
  })
  // Another container is another stack; every other setting reaches the one that stands, and its toasts stay.
  const made = useMade(
    () => local.container ?? document.body,
    () => ({}),
    (container) => {
      const toaster = createToaster({
        ...settings(),
        container,
        onExpandedChange: (open) => local.onExpandedChange?.(open),
      })
      if (local.defaultExpanded === true && options.expanded === undefined) toaster.setExpanded(true)
      toasters.push(toaster)
      for (const run of waiting.splice(0)) run(toaster)
      return {
        configure: (now: Parameters<Toaster['configure']>[0]) => {
          toaster.configure(now)
        },
        destroy: () => {
          toasters.splice(toasters.indexOf(toaster), 1)
          toaster.destroy()
        },
      }
    },
  )
  // (`on` does not hand over what a deferred first run read.)
  let told = untrack(settings)
  createEffect(
    on(
      settings,
      (now) => {
        made()?.configure({ ...unsaid(told), ...now })
        told = now
      },
      { defer: true },
    ),
  )
  return null
}

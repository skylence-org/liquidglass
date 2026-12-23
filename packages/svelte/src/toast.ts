import type { GlassToaster, GlassToastOptions, PromiseMessages, ToastType } from '@skylence-ai/liquidglass'

/** The toasters on the page, newest last: `toast()` shows in the last one, and what was asked before any stood waits for it. */
const toasters: GlassToaster[] = []
const waiting: ((toaster: GlassToaster) => void)[] = []

/** Puts a toaster on the page's list, and shows it what waited for one. Returns what takes it off. */
export function stand(toaster: GlassToaster): () => void {
  toasters.push(toaster)
  for (const run of waiting.splice(0)) run(toaster)
  return () => {
    toasters.splice(toasters.indexOf(toaster), 1)
  }
}

/** Runs now where a toaster stands, else when one mounts (a toast asked for before the first render is shown, not lost). */
function later(run: (toaster: GlassToaster) => void): void {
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

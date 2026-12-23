import type { GlassToaster as Toaster, GlassToastOptions, PromiseMessages, ToastType } from '@skylence-ai/liquidglass'

/** The toasters on the page, newest last: `toast()` shows in the last one, and what was asked before any stood waits for it. */
const toasters: Toaster[] = []
const waiting: ((toaster: Toaster) => void)[] = []

/** Runs now where a toaster stands, else once there is one (a toast asked for before the first render is shown, not lost). */
function later(run: (toaster: Toaster) => void): void {
  const toaster = toasters.at(-1)
  if (toaster !== undefined) run(toaster)
  // (On the server none ever will: what waited there would be held for as long as the server runs.)
  else if (typeof document !== 'undefined') waiting.push(run)
}

/** Shows a toast in the page's toaster: a title, or the toast's options. Returns its id, once it is shown; before there is a toaster it waits for one. On the server it does nothing. */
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
 * Shows a toast from anywhere, in the `lgGlassToaster` on the page (the last one, if there
 * are several). `toast('Saved')`, `toast.success('Saved')`. Returns the toast's id, or
 * `undefined` when there is no toaster yet: the toast then waits and is shown once there is.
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
    // (Before there is a toaster, its loading toast waits for one; the promise is the caller's either way.)
    later((toaster) => {
      void toaster.promise(promise, messages)
    })
    return promise
  },
})

/** A toaster stands: what was asked for before is shown in it. The function returned says that it is gone. */
export function stand(toaster: Toaster): () => void {
  toasters.push(toaster)
  for (const run of waiting.splice(0)) run(toaster)
  return () => {
    toasters.splice(toasters.indexOf(toaster), 1)
  }
}

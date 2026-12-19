/** A toast that follows a promise. */

import type { GlassToaster, PromiseMessages } from './toast-types.ts'

/** Shows a `loading` toast, and turns it into `success` or `error` as the promise settles. Returns the promise as it was. */
export function trackPromise<T>(
  toaster: Pick<GlassToaster, 'show' | 'update'>,
  promise: Promise<T>,
  messages: PromiseMessages<T>,
): Promise<T> {
  const id = toaster.show({ title: messages.loading, type: 'loading' })
  promise.then(
    (value) => {
      const title = typeof messages.success === 'function' ? messages.success(value) : messages.success
      toaster.update(id, { title, type: 'success' })
    },
    (reason: unknown) => {
      const title = typeof messages.error === 'function' ? messages.error(reason) : messages.error
      toaster.update(id, { title, type: 'error' })
    },
  )
  return promise
}

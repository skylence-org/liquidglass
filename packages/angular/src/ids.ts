import { APP_ID, inject, Injectable } from '@angular/core'

/** Counts the ids of one application. A server makes one for each request, so the same page has the same ids in each, and in the browser. */
@Injectable({ providedIn: 'root' })
class Ids {
  // (Two applications on one page have an `APP_ID` each: Angular asks for that. `ng` is the one it gives.)
  readonly #app = inject(APP_ID)
  #last = 0

  next(name: string): string {
    return `glass-${name}-${this.#app === 'ng' ? '' : `${this.#app}-`}${++this.#last}`
  }
}

/** An id of the page's own. Call it in an injection context. */
export const uniqueId = (name: string): string => inject(Ids).next(name)

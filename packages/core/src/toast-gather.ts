/**
 * The page leaning in towards a toast as it arrives (page-effects' `gatherPage`, Liquid Glass UI's
 * GlassToast): the page effects are a module of their own, loaded here the first time a toaster
 * that gathers is made, so a build that never makes one does not carry them. A toast shown before
 * the module is in comes up as it does without a gather.
 */

import type * as Effects from './page-effects/index.ts'

/** How long after a toast is shown the page begins to lean in for it (ms): by then a toast that was only passing through has gone. */
export const LEAD = 48

/**
 * A toast comes up once the page has leant in `wait` of the way (a share of the lean's time,
 * `GATHER.in`), and the ring the page softens in round the place it leans towards is `haze` px
 * wide: wider for a toast than for anything else that leans the page (`GATHER.haze`).
 */
export const ARRIVE = { wait: 0.5, haze: 40 }

let effects: typeof Effects | null = null
let loading: Promise<void> | null = null

/** Loads the page effects, once. Settles when they are in or could not be loaded (the next call tries again). */
export function loadGather(): Promise<void> {
  loading ??= import('./page-effects/index.ts').then(
    (loaded) => {
      effects = loaded
    },
    () => {
      loading = null
    },
  )
  return loading
}

/** Where the page leans in towards: the middle of a toast's place in the stack (CSS px), whatever size it has while it grows. */
export function toastCentre(
  region: Pick<DOMRectReadOnly, 'left' | 'top' | 'bottom' | 'width'>,
  side: 'top' | 'bottom',
  height: number,
  shift: number,
): { x: number; y: number } {
  const x = region.left + region.width / 2
  // The toast stands on the edge the stack is fixed to, `shift` px further in.
  return { x, y: side === 'top' ? region.top + shift + height / 2 : region.bottom - shift - height / 2 }
}

/** A toast that is met by the page: cancelling it ends what it started if the toast goes before it has played. */
export type Arrival = { cancel: () => void }

/**
 * Meets a toast that has just been shown: the page leans in towards it `LEAD` ms from now, if it
 * is still there, and `rise` (the toast coming up) is called once the page is half way in.
 * Null where nothing meets it (the effects are not in, no WebGL2, a hidden page): the toast comes up at once.
 */
export function meet(
  win: Window & typeof globalThis,
  toast: { region: HTMLElement; element: HTMLElement; side: 'top' | 'bottom' },
  rise: () => void,
): Arrival | null {
  const loaded = effects
  if (loaded === null || !loaded.canGather()) return null
  const { region, element, side } = toast
  let stop: (() => void) | null = null
  const lean = win.setTimeout(() => {
    // A toast that came in front of this one is the one the page meets.
    if (!element.isConnected || element.dataset['ending'] !== undefined || element.dataset['front'] === undefined)
      return
    const shift = Number(element.style.getPropertyValue('--glass-toast-shift').replace('px', ''))
    const at = toastCentre(region.getBoundingClientRect(), side, element.offsetHeight, shift)
    stop = loaded.gatherPage(at, { skip: (el) => el === region, haze: ARRIVE.haze })
  }, LEAD)
  const up = win.setTimeout(rise, LEAD + Math.round(loaded.GATHER.in * ARRIVE.wait))
  return {
    cancel: () => {
      win.clearTimeout(lean)
      win.clearTimeout(up)
      stop?.()
      stop = null
    },
  }
}

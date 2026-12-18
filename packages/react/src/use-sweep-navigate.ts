import { sweepFrom, sweepPage, type SweepOptions } from '@skylence-ai/liquidglass/page-effects'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

/** What a sweeping navigation takes over `sweepPage`'s options: `at`, `keep`, `under`, `span` and `above` come from the control that was pressed (`sweepFrom`), unless given. */
export type SweepNavigateOptions = Partial<Omit<SweepOptions, 'work' | 'change'>> & {
  /** What the route waits on before the wave starts (code loaded, data resolved), as `sweepPage`'s `work`. Default: nothing. */
  ready?: Promise<unknown>
}

/**
 * A navigation behind a sweep, for an App Router app: a view transition captures the new page when the
 * callback that changes it has settled, so the callback must not settle before the new route is on the
 * screen. `navigate` is the router's own (`router.push` of Next.js), `pathname` the current one
 * (`usePathname()`): the callback settles when `pathname` has changed, which is after React has committed the
 * new route (a layout effect), and the wave is drawn over the page it has made.
 *
 * Returns `go(href, control, options)`: whether the sweep played. Where none can play (no view
 * transitions, a sweep on the screen already) the navigation is made at once, as without a sweep, and `go`
 * returns false.
 */
export function useSweepNavigate(
  navigate: (href: string) => unknown,
  pathname: string,
): (href: string, control: Element, options?: SweepNavigateOptions) => boolean {
  const here = useRef(pathname)
  const pending = useRef<(() => void) | null>(null)
  const last = useRef(navigate)
  useEffect(() => {
    last.current = navigate
  }, [navigate])
  useLayoutEffect(() => {
    here.current = pathname
    // The new route is committed: the transition may take its picture.
    pending.current?.()
    pending.current = null
  }, [pathname])
  return useCallback((href, control, options = {}) => {
    const { ready, ...own } = options
    const target = new URL(href, location.href).pathname
    const arrive = (): Promise<void> =>
      new Promise<void>((resolve) => {
        pending.current = resolve
        last.current(href)
        // A navigation to where the page is already gives no commit to wait for.
        if (target === here.current) resolve()
      })
    const played = sweepPage({
      ...sweepFrom(control, own.from),
      ...own,
      work: ready ?? Promise.resolve(),
      change: arrive,
    })
    if (!played) last.current(href)
    return played
  }, [])
}

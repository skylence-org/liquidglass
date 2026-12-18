import type { SweepOptions } from '@skylence-ai/liquidglass/page-effects'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

/** What a sweeping navigation takes over `sweepPage`'s options: `at`, `keep`, `under`, `span` and `above` come from the control that was pressed (`sweepFrom`), unless given. */
export type SweepNavigateOptions = Partial<Omit<SweepOptions, 'work' | 'change'>> & {
  /** What the route waits on before the wave starts (code loaded, data resolved), as `sweepPage`'s `work`. Default: nothing. */
  ready?: Promise<unknown>
}

/** The resolver of the navigation the route's commit waits for, where the page is, and whether the component that asked is still there. */
function useCommit(pathname: string) {
  const here = useRef(pathname)
  const pending = useRef<(() => void) | null>(null)
  const mounted = useRef(true)
  // The route may take the component that asked away with it: the new route is committed all the same.
  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      pending.current?.()
      pending.current = null
    }
  }, [])
  useLayoutEffect(() => {
    here.current = pathname
    // The new route is committed: the transition may take its picture.
    pending.current?.()
    pending.current = null
  }, [pathname])
  return { here, pending, mounted }
}

/**
 * A navigation behind a sweep, for an App Router app: a view transition captures the new page when the
 * callback that changes it has settled, so the callback must not settle before the new route is on the
 * screen. `navigate` is the router's own (`router.push` of Next.js), `pathname` the current one
 * (`usePathname()`): the callback settles when `pathname` has changed, which is after React has committed the
 * new route (a layout effect), and the wave is drawn over the page it has made.
 *
 * Returns `go(href, control, options)`: a promise of whether the sweep played. The page effects load when it is
 * first called, not with this binding. Where none can play (no view transitions, a sweep on the screen already,
 * a module that does not load) the navigation is made at once, as without a sweep, and it resolves false. A navigation
 * that is deferred (the sweep was ended before its `ready` settled) and finds the route changed since `go` was called
 * is dropped: the promise has resolved by then, with whether the sweep played.
 */
export function useSweepNavigate(
  navigate: (href: string) => unknown,
  pathname: string,
): (href: string, control: Element, options?: SweepNavigateOptions) => Promise<boolean> {
  const { here, pending, mounted } = useCommit(pathname)
  const last = useRef(navigate)
  useEffect(() => {
    last.current = navigate
  }, [navigate])
  return useCallback(async (href, control, options = {}) => {
    const { ready, ...own } = options
    const target = new URL(href, location.href).pathname
    const from = here.current
    const arrive = (): Promise<void> =>
      new Promise<void>((resolve) => {
        // The component has gone (the user took another link), or the route is not the one the page was on when this
        // was asked for (a navigation of the user's own, while a sweep that ended early waited for its work): the
        // user's own navigation is not overridden.
        if (!mounted.current || here.current !== from) {
          resolve()
          return
        }
        pending.current = resolve
        last.current(href)
        // A navigation to where the page is already gives no commit to wait for.
        if (target === here.current) resolve()
      })
    let played = false
    try {
      const { sweepFrom, sweepPage } = await import('@skylence-ai/liquidglass/page-effects')
      played = sweepPage({
        ...sweepFrom(control, own.from),
        ...own,
        work: ready ?? Promise.resolve(),
        change: arrive,
      })
    } catch {
      played = false
    }
    if (!played) last.current(href)
    return played
  }, [])
}

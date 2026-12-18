import type { SweepOptions } from '@skylence-ai/liquidglass/page-effects'
import { nextTick } from 'vue'

/** A router that navigates by a location: vue-router's, and so Nuxt's. */
export type SweepRouter<To> = {
  push: (to: To) => unknown
  /** vue-router's (and Nuxt's) `currentRoute`: when given, a navigation that is deferred checks that the route is still the one it was asked for on.
   * Without it, as with a bare `{ push }` wrapper (such as one around Nuxt's `navigateTo`), a deferred navigation is made even when the route has changed since. */
  currentRoute?: { readonly value: unknown }
}

/** What a sweeping navigation takes over `sweepPage`'s options: `at`, `keep`, `under`, `span` and `above` come from the control that was pressed (`sweepFrom`), unless given. */
export type SweepNavigateOptions = Partial<Omit<SweepOptions, 'work' | 'change'>> & {
  /** What the route waits on before the wave starts (code loaded, data resolved), as `sweepPage`'s `work`. Default: nothing. */
  ready?: Promise<unknown>
  /**
   * Resolved once the new route is on the screen, in addition to the router's own navigation and the render
   * that follows it. Called as the navigation starts, so a hook can be armed first: Nuxt's `page:finish` (the
   * page's suspense has resolved) is `() => new Promise((done) => nuxtApp.hooks.hookOnce('page:finish', done))`.
   */
  committed?: () => Promise<unknown>
}

/**
 * A navigation behind a sweep: a view transition captures the new page when the callback that changes
 * it has settled, so the callback waits for the router to finish (`router.push` resolves once the
 * route is confirmed) and for Vue's render of it (`nextTick`), and for `committed` where there is one.
 * The wave is drawn over the page it has made. Resolves to whether the sweep played; the page effects load when
 * it is first called, not with this binding. Where none can play (no view transitions, a sweep on the screen
 * already, a module that does not load) the navigation is made at once, as without a sweep. A push that is deferred
 * (the sweep was ended before its `ready` settled) and finds `router.currentRoute` changed since the call is dropped:
 * the promise has resolved by then, with whether the sweep played.
 *
 * In Nuxt, leave `experimental.viewTransition` off for the routes that sweep: it starts a view transition of its
 * own on every navigation, and only one can run.
 */
export async function sweepNavigate<To>(
  router: SweepRouter<To>,
  to: To,
  control: Element,
  options: SweepNavigateOptions = {},
): Promise<boolean> {
  const { ready, committed, ...own } = options
  /** Where the page was when this was asked for: a route the user has gone to since is not overridden by a deferred push. */
  const from = router.currentRoute?.value
  const arrive = async (): Promise<void> => {
    // (A sweep ended before its `ready` settled makes this late: the route the user has taken meanwhile stands.)
    if (router.currentRoute !== undefined && router.currentRoute.value !== from) return
    const armed = committed?.()
    await router.push(to)
    await nextTick()
    await armed
  }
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
  if (!played) await router.push(to)
  return played
}

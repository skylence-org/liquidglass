import { sweepFrom, sweepPage, type SweepOptions } from '@skylence-ai/liquidglass/page-effects'
import { nextTick } from 'vue'

/** A router that navigates by a location: vue-router's, and so Nuxt's. */
export type SweepRouter<To> = { push: (to: To) => unknown }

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
 * The wave is drawn over the page it has made. Returns whether the sweep played; where none can (no view
 * transitions, a sweep on the screen already) the navigation is made at once, as without a sweep.
 *
 * In Nuxt, leave `experimental.viewTransition` off for the routes that sweep: it starts a view transition of its
 * own on every navigation, and only one can run.
 */
export function sweepNavigate<To>(
  router: SweepRouter<To>,
  to: To,
  control: Element,
  options: SweepNavigateOptions = {},
): boolean {
  const { ready, committed, ...own } = options
  const arrive = async (): Promise<void> => {
    const armed = committed?.()
    await router.push(to)
    await nextTick()
    await armed
  }
  const played = sweepPage({
    ...sweepFrom(control, own.from),
    ...own,
    work: ready ?? Promise.resolve(),
    change: arrive,
  })
  if (!played) void router.push(to)
  return played
}

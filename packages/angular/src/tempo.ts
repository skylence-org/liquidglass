import { afterNextRender, computed, DestroyRef, inject, signal, type Signal } from '@angular/core'
import { onGlassTempo, tempoOf, type GlassTempo } from '@skylence-ai/liquidglass'

/**
 * A component's tempo as a signal: its own (`own`), else the page's (`setGlassTempo`), kept up to date. The page's is
 * read once the component has rendered in the browser, so the server and the client render the same markup. Call it
 * in an injection context.
 */
export function glassTempo(own?: () => GlassTempo | undefined): Signal<GlassTempo> {
  const page = signal<GlassTempo>('default')
  const destroyed = inject(DestroyRef)
  const read = (): void => {
    page.set(tempoOf())
  }
  afterNextRender(() => {
    read()
    destroyed.onDestroy(onGlassTempo(read))
  })
  return computed(() => own?.() ?? page())
}

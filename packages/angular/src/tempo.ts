import { afterNextRender, computed, DestroyRef, inject, signal, type Signal } from '@angular/core'
import { onGlassTempo, tempoOf, type GlassTempo } from '@skylence-ai/liquidglass'

/**
 * The page's tempo (`setGlassTempo`) as a signal, kept up to date, or the component's own (`own`) where it has one. The page's is
 * read once the component has rendered in the browser, so the server and the client render the same markup. Call it
 * in an injection context.
 */
export function injectGlassTempo(own?: () => GlassTempo | undefined): Signal<GlassTempo> {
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

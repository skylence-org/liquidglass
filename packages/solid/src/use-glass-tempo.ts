import { onGlassTempo, tempoOf, type GlassTempo } from '@skylence-ai/liquidglass'
import { createSignal, onCleanup, onMount, type Accessor } from 'solid-js'

/**
 * A component's tempo: its own (`own`, read as an accessor), else the page's (`setGlassTempo`), kept up to date. The
 * page's is read once the component has mounted, so the server and the client render the same markup.
 */
export function useGlassTempo(own?: Accessor<GlassTempo | undefined>): Accessor<GlassTempo> {
  const [page, setPage] = createSignal<GlassTempo>('default')
  const read = (): void => {
    setPage(tempoOf())
  }
  onMount(() => {
    read()
    onCleanup(onGlassTempo(read))
  })
  return () => own?.() ?? page()
}

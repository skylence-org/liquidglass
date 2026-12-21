import { onGlassTempo, tempoOf, type GlassTempo } from '@skylence-ai/liquidglass'
import { useSyncExternalStore } from 'react'

/** A component's tempo, as React state: its own `tempo`, else the page's (`setGlassTempo`), kept up to date. */
export function useGlassTempo(own?: GlassTempo): GlassTempo {
  return useSyncExternalStore(
    onGlassTempo,
    () => tempoOf(own),
    () => own ?? 'default',
  )
}

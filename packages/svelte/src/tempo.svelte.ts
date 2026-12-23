import { onGlassTempo, tempoOf, type GlassTempo } from '@skylence-ai/liquidglass'
import { createSubscriber } from 'svelte/reactivity'

const follow = createSubscriber((update) => onGlassTempo(update))

/** A component's tempo: its own `tempo`, else the page's (`setGlassTempo`). Read in a template or an effect, it is kept up to date. */
export function tempo(own?: GlassTempo): GlassTempo {
  follow()
  return tempoOf(own)
}

/** The page's tempo as state: `pageTempo.current`, read in a template, a `$derived` or an effect, is kept up to date as `setGlassTempo` changes it. */
export const pageTempo: { readonly current: GlassTempo } = {
  get current() {
    return tempo()
  },
}

import { onGlassTempo, tempoOf, type GlassTempo } from '@skylence-ai/liquidglass'
import { computed, onBeforeUnmount, onMounted, shallowRef, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'

/**
 * A component's tempo, as a ref: its own `tempo` (a value, a ref or a getter), else the page's
 * (`setGlassTempo`), kept up to date. The page's is read once the component has mounted, so the server and
 * the client render the same markup.
 */
export function useGlassTempo(own?: MaybeRefOrGetter<GlassTempo | undefined>): ComputedRef<GlassTempo> {
  const page = shallowRef<GlassTempo>('default')
  const read = (): void => {
    page.value = tempoOf()
  }
  let stop: (() => void) | undefined
  onMounted(() => {
    read()
    stop = onGlassTempo(read)
  })
  onBeforeUnmount(() => {
    stop?.()
  })
  return computed(() => toValue(own) ?? page.value)
}

<script lang="ts">
  import { createToaster, type GlassToaster as Toaster, type GlassToasterSettings } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import type { GlassToasterProps } from './composites.js'
  import { given } from './made.svelte.js'
  import { stand } from './toast.js'

  /**
   * A stack of glass toasts at one corner or edge of the screen. Mount it once, near the root of the
   * app; `toast()` then shows a toast from anywhere. It renders nothing itself: the stack stands in
   * the top layer (`container`, `document.body` by default). A toast is card glass over whatever
   * lies behind it: the css tier, or webgl2 where you pass a `backdrop`. Its look before the glass
   * draws, and where it cannot, comes from `glass.css` (`data-glass-toast`). The stack opens into a
   * list when it is pressed or focused (`bind:expanded` follows it), timers wait while the pointer or
   * the focus is on it, a toast is swiped away towards its edge, and each is a live region (`status`,
   * or `alert` for an error or a warning). `labels` puts the words in the page's language.
   */
  let {
    expanded = $bindable(),
    defaultExpanded = false,
    onExpandedChange,
    container,
    backdrop,
    ...options
  }: GlassToasterProps = $props()

  const settings = (): GlassToasterSettings => given({ ...options, expanded, backdrop: backdrop ?? undefined })
  let toaster: Toaster | null = null
  const make = (place: HTMLElement | undefined): (() => void) => {
    const made = createToaster({
      ...settings(),
      ...(place === undefined ? {} : { container: place }),
      onExpandedChange: (open) => {
        expanded = open
        onExpandedChange?.(open)
      },
    })
    if (defaultExpanded && expanded === undefined) made.setExpanded(true)
    toaster = made
    const leave = stand(made)
    return () => {
      leave()
      toaster = null
      made.destroy()
    }
  }
  // Another container is another stack; every other setting reaches the one that stands, and its toasts stay.
  $effect(() => {
    const place = container
    return untrack(() => make(place))
  })
  // A setting that is no longer said is its default again.
  let told: GlassToasterSettings = {}
  $effect(() => {
    const now = settings()
    const unsaid = Object.fromEntries(Object.keys(told).map((name) => [name, undefined]))
    toaster?.configure({ ...unsaid, ...now })
    told = now
  })
</script>

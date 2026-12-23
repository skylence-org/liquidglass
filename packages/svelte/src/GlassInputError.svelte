<script lang="ts">
  import { createInputError } from '@skylence-ai/liquidglass'

  import { made, stable } from './made.svelte.js'
  import type { GlassInputErrorProps } from './types.js'

  /**
   * The message of a GlassInput that failed its check, as a pill under the field, after Liquid Glass
   * UI's GlassInputError. Put it right after the GlassInput, in the same parent: it takes no room (the
   * pill floats over what is below, as a tooltip does), its text stays in the page for screen readers
   * (the input is described by it) while the value is wrong, and `match` says which problem it is the
   * message for: a validity flag (`'valueMissing'`, `'typeMismatch'`…), `true` for an error of your own
   * (`aria-invalid` on the input), or none for any.
   */
  let { children, match, hideAfter, onShownChange, class: className }: GlassInputErrorProps = $props()

  const options = stable(() => ({ match, hideAfter }))
</script>

<div
  data-glass-error=""
  class={className}
  {@attach made(options(), (node, given) =>
    createInputError(node, { ...given, onShownChange: (shown) => onShownChange?.(shown) }),
  )}
>
  <span data-glass-error-text="">{@render children()}</span>
</div>

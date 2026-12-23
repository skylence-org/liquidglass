<script lang="ts">
  import { choiceAround } from './button-group.js'
  import type { GlassButtonGroupSeparatorProps } from './composites.js'

  /** A hairline between two items. It turns with the group. */
  let props: GlassButtonGroupSeparatorProps = $props()

  const choice = choiceAround()
</script>

<span
  role="separator"
  aria-orientation={choice?.vertical === true ? 'horizontal' : 'vertical'}
  data-glass-separator=""
  {...props}
></span>

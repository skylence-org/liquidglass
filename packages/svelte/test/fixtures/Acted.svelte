<script lang="ts">
  import { glassAction, type GlassAttachmentOptions } from '../../src/index.ts'

  let options: GlassAttachmentOptions = $props()
</script>

<div id="a" data-glass="" use:glassAction={{ ...options }}>Hello</div>

<script lang="ts">
  import { glass, type GlassAttachmentOptions } from '../../src/index.ts'

  let { backdrop, ...options }: GlassAttachmentOptions = $props()
</script>

<a
  id="b"
  href="#docs"
  data-glass=""
  data-glass-button=""
  data-glass-size="lg"
  style="position: absolute; left: 20px; top: 40px"
  {@attach glass({ backdrop, interactive: true, ...options })}>Read the docs</a
>

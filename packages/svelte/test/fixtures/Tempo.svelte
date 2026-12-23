<script lang="ts">
  import { GlassAccordion, GlassSearch, pageTempo, type GlassTempo } from '../../src/index.ts'

  let { tempo }: { tempo?: GlassTempo | undefined } = $props()
</script>

<output>{pageTempo.current}</output>
<GlassAccordion tier="css" {tempo} />
<GlassSearch tier="css" label="Search" layers={[]} {tempo} />

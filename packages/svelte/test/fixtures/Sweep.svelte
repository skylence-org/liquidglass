<script lang="ts">
  import { GlassActionButton } from '../../src/index.ts'

  let { work }: { work: () => Promise<void> } = $props()
  let page = $state('old')
  const change = (): void => {
    page = 'new'
  }
</script>

<GlassActionButton id="b" tier="css" label="Go" onAction={work} sweep={{ change }} />
<p id="page">{page}</p>

<script lang="ts">
  import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassSwap } from '../../src/index.ts'

  /** A label in a glass button, in an item of a group and on its own; in the button it can be an element. */
  let { label, whole = false }: { label: string; whole?: boolean } = $props()
</script>

{#snippet icon()}<svg></svg>{/snippet}
<GlassButton id="b" tier="css" {icon}>{#if whole}<b>{label}</b>{:else}{label}{/if}</GlassButton>
<GlassButtonGroup tier="css"><GlassButtonGroupItem id="i">{label}</GlassButtonGroupItem></GlassButtonGroup>
<GlassSwap id="s">{label}</GlassSwap>

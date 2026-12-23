<script lang="ts">
  import { createAttachmentKey } from 'svelte/attachments'

  import GlassButton from './GlassButton.svelte'
  import type { Popup } from './popup.svelte.js'
  import type { PopupTriggerProps } from './popups.js'

  /** The button a popup lies against. The core hears its press and its keys: it only has to know the element. */
  let {
    popup,
    opens,
    children,
    child,
    ref = $bindable(null),
    ...rest
  }: PopupTriggerProps & { popup: Popup; opens: 'dialog' | 'menu' } = $props()

  const known = {
    [createAttachmentKey()]: (node: HTMLElement) => {
      popup.trigger = node
      return () => {
        popup.trigger = null
      }
    },
  }
  const marks = $derived({
    'aria-haspopup': opens,
    'aria-expanded': popup.open,
    'aria-controls': popup.id,
  } as const)
</script>

{#if child}{@render child({ ...marks, ...known })}{:else}<GlassButton {...marks} {...rest} {...known} bind:ref
    >{@render children?.()}</GlassButton
  >{/if}

<script lang="ts">
  import { createAttachmentKey } from 'svelte/attachments'

  import type { GlassDialogTriggerProps } from './composites.js'
  import { dialogAround } from './dialog.js'
  import GlassButton from './GlassButton.svelte'

  /** The button that opens the dialog: a GlassButton, with its props, or (`child`) your own button with the props it is given. */
  let { children, child, onclick, ref = $bindable(null), ...rest }: GlassDialogTriggerProps = $props()

  const dialog = dialogAround()
  const pressed: typeof onclick = (event) => {
    onclick?.(event)
    if (!event.defaultPrevented) dialog.change(!dialog.open, { reason: 'trigger', returnValue: '' })
  }
  const known = {
    onclick: pressed,
    [createAttachmentKey()]: (node: Element) => {
      dialog.trigger = node
      return () => {
        dialog.trigger = null
      }
    },
  }
  const marks = $derived({
    'aria-haspopup': 'dialog',
    'aria-expanded': dialog.open,
    'aria-controls': dialog.id,
  } as const)
</script>

{#if child}{@render child({ ...marks, ...known })}{:else}<GlassButton {...marks} {...rest} {...known} bind:ref
    >{@render children?.()}</GlassButton
  >{/if}

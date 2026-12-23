<script lang="ts">
  import { createDialog, type GlassDialog } from '@skylence-ai/liquidglass'
  import { onMount, untrack } from 'svelte'
  import type { Attachment } from 'svelte/attachments'

  import type { GlassDialogContentProps } from './composites.js'
  import { dialogAround } from './dialog.js'
  import { inlineStyle } from './glass.js'
  import { made, stable } from './made.svelte.js'

  /**
   * The pane, in the middle of the page (of its frame with `inline`), and the dim behind it. 28rem wide at most (20rem
   * for an alert; `class` or `--glass-dialog-width` for another), and never a scroll box itself (the glass is drawn
   * a little past its edge): long content scrolls in an element of its own inside. It is rendered closed and shown by
   * the browser when the dialog opens; beside the page (`modal={false}`) it is moved to the body, out of any box that
   * clips it.
   */
  let {
    children,
    dim,
    tint,
    blur,
    optics,
    backdrop,
    live,
    tier,
    inline = false,
    closeOnEscape,
    closeOnOutsidePress,
    style,
    ref = $bindable(null),
    ...rest
  }: GlassDialogContentProps = $props()

  const dialog = dialogAround()
  const beside = $derived(!inline && dialog.modal !== true)
  // The body is there once the page is: the server renders a pane beside the page nowhere.
  let mounted = $state(false)
  onMount(() => {
    mounted = true
  })
  const toBody: Attachment = (node) => {
    node.ownerDocument.body.append(node)
    // (Svelte takes away what stands where it put it: a pane that was moved is ours to take.)
    return () => {
      node.remove()
    }
  }

  const options = stable(() => ({
    alert: dialog.alert,
    modal: dialog.modal,
    inline,
    dim,
    tint,
    blur,
    optics,
    backdrop: backdrop ?? undefined,
    live,
    tier,
    closeOnEscape,
    closeOnOutsidePress,
  }))
  let pane: GlassDialog | null = null
  $effect(() => {
    if (dialog.open) pane?.show()
    else pane?.close(dialog.returnValue)
  })
  // The trigger names the pane by its id.
  $effect(() => {
    dialog.named = rest.id ?? undefined
    return () => {
      dialog.named = undefined
    }
  })
  const firstStyle = untrack(() => style)
</script>

{#if !beside || mounted}{#key beside}<dialog
      id={dialog.id}
      data-glass-dialog=""
      data-glass-card=""
      data-glass-alert={dialog.alert ? '' : undefined}
      data-glass-inline={inline ? '' : undefined}
      role={dialog.alert ? 'alertdialog' : undefined}
      tabindex={-1}
      style={firstStyle}
      {...rest}
      bind:this={ref}
      {@attach beside && toBody}
      {@attach made(
        options(),
        (node: HTMLDialogElement, now) => {
          const made = createDialog(node, {
            ...now,
            ignore: () => (dialog.trigger === null ? [] : [dialog.trigger]),
            onDismiss: (dismissal) => dialog.change(false, dismissal),
          })
          if (dialog.open) made.show()
          return made
        },
        (made) => {
          pane = made
        },
      )}
      {@attach inlineStyle(style)}>{@render children?.()}</dialog
    >{/key}{/if}

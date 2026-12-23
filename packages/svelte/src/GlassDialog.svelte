<script lang="ts">
  import { untrack } from 'svelte'

  import type { GlassDialogProps } from './composites.js'
  import { shareDialog } from './dialog.js'

  /**
   * A dialog made of glass, after Liquid Glass UI's GlassDialog: a pane of card glass frosted further that rises in the
   * middle of the page over a dim, laid out as the Alerts page of Apple's Human Interface Guidelines. A real
   * `<dialog>`: the browser gives the top layer, the inert page and the focus trap, and the core adds the held scroll,
   * Escape, Command-Period and the press outside (createDialog). Open it with the trigger, `bind:open` or `defaultOpen`.
   *
   *     <GlassDialog>
   *       <GlassDialogTrigger>Rename</GlassDialogTrigger>
   *       <GlassDialogContent>
   *         <GlassDialogTitle>Rename Board</GlassDialogTitle>
   *         <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
   *         <GlassDialogFooter>
   *           <GlassDialogClose>Cancel</GlassDialogClose>
   *           <GlassDialogClose variant="solid">Save</GlassDialogClose>
   *         </GlassDialogFooter>
   *       </GlassDialogContent>
   *     </GlassDialog>
   *
   * `modal`: `true` (the default) is over the page, in the top layer, the page inert and held still; `false` is beside
   * the page, nothing dimmed; `'trap-focus'` leaves the page live but dimmed, and Tab stays inside (pair it with
   * `inline`). `alert` is for a question that must be answered: always modal, a press outside does not close it, the
   * pane is narrower, and focus starts on its first Close part, the least destructive answer.
   */
  let {
    children,
    open = $bindable(),
    defaultOpen = false,
    onOpenChange,
    modal = true,
    alert = false,
  }: GlassDialogProps = $props()

  const made = $props.id()
  let named = $state<string | undefined>()
  const start = untrack(() => defaultOpen)
  const shown = $derived(open ?? start)
  shareDialog({
    get open() {
      return shown
    },
    get alert() {
      return alert
    },
    get modal() {
      return alert ? true : modal
    },
    get id() {
      return named ?? made
    },
    get named() {
      return named
    },
    set named(id) {
      named = id
    },
    trigger: null,
    returnValue: '',
    change(next, details) {
      this.returnValue = details.returnValue
      open = next
      onOpenChange?.(next, details)
      return shown === next
    },
  })
</script>

{@render children?.()}

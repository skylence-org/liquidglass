<script lang="ts">
  import type { GlassDialogCloseProps } from './composites.js'
  import { dialogAround } from './dialog.js'

  /**
   * A button that closes the dialog; `onclick` runs as it does (`preventDefault()` keeps it open). Its `value` is
   * reported as the `returnValue` of `onOpenChange`. With `type="submit"` inside a `<form method="dialog">` it submits
   * the form instead, and the form closes the dialog once it is valid.
   */
  let {
    variant = 'quiet',
    action,
    onclick,
    type = 'button',
    value,
    children,
    ...rest
  }: GlassDialogCloseProps = $props()

  const dialog = dialogAround()
  let pending = $state(false)
  const close = (): void => {
    dialog.change(false, { reason: 'close', returnValue: typeof value === 'string' ? value : '' })
  }
  const run = async (result: Promise<unknown>): Promise<void> => {
    pending = true
    try {
      await result
      close()
    } catch {
      // The action failed: the dialog stays open for another try.
    } finally {
      pending = false
    }
  }
  const pressed: typeof onclick = (event) => {
    onclick?.(event)
    if (event.defaultPrevented || type === 'submit') return
    const result = action?.(event)
    if (result instanceof Promise) void run(result)
    else close()
  }
</script>

<button
  data-glass-dialog-close=""
  data-glass-dialog-hold=""
  data-variant={variant}
  data-pending={pending ? '' : undefined}
  {type}
  {value}
  {...rest}
  onclick={pressed}>{@render children?.()}</button
>

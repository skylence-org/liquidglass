<script lang="ts">
  import { createActionButton, type GlassActionButton as ActionButton, type GlassActionLive } from '@skylence-ai/liquidglass'
  import { flushSync, untrack } from 'svelte'

  import type { GlassActionButtonProps } from './composites.js'
  import { inlineStyle } from './glass.js'
  import { made, stable } from './made.svelte.js'

  /**
   * A button for one async action, after Liquid Glass UI's GlassActionButton: a real `<button>`
   * (type `button` unless you say otherwise) that is the glass itself. Press it and `onAction` runs; return
   * its promise and the button stays pending (a spinner, `pendingLabel`, `aria-busy`) until it
   * settles, then shows `successLabel` with a check and swells once, lit at its centre. A
   * failure puts the idle label back (`errorLabel` in its place until the next press) and calls
   * `onActionError`. `resetAfter` (ms) goes back to idle after a success; `resetKey` does it on demand.
   * It answers the pointer and the keys once it draws on the webgl2 tier (clear glass from a `backdrop`,
   * tinted glass with none), and is plain CSS before that and where that cannot draw (`glass.css`,
   * `data-glass-action-button`). `sweep` turns the page on a success: the page leans in while the action
   * runs, a band of colour crosses the screen, and the success (with your `change`) lands behind it. The
   * droplet beside the label splits off at rest and melts in while it runs, on the same glass.
   */
  let {
    label,
    onAction,
    onActionError,
    pendingLabel,
    successLabel,
    errorLabel,
    resetAfter,
    resetKey,
    sweep,
    icon,
    size = 'md',
    refraction,
    bevel,
    tint,
    material,
    backdrop,
    live,
    pull,
    tier,
    type = 'button',
    style,
    ref = $bindable(null),
    ...rest
  }: GlassActionButtonProps = $props()

  /** The page's turn with a `change` of yours: it writes to state, flushed where it runs (the new page has to be there when it returns). */
  const flushed = (turn: GlassActionButtonProps['sweep']): GlassActionButtonProps['sweep'] => {
    if (turn === undefined || typeof turn === 'boolean' || turn.change === undefined) return turn
    const { change } = turn
    return { ...turn, change: () => flushSync(change) }
  }
  /** What the button says and does besides what its glass is made of: told as it changes. */
  const told = (): Partial<GlassActionLive> => ({
    label,
    pendingLabel,
    successLabel,
    errorLabel,
    resetAfter,
    sweep: flushed(sweep),
  })
  const options = stable(() => ({
    size,
    refraction,
    bevel,
    tint,
    material,
    backdrop: backdrop ?? undefined,
    live,
    pull,
    tier,
  }))
  let button: ActionButton | null = null
  $effect(() => {
    const now = told()
    button?.set(now)
  })
  let last = untrack(() => resetKey)
  $effect(() => {
    if (Object.is(last, resetKey)) return
    last = resetKey
    button?.reset()
  })
  // The words as the server renders them: from then on the glass writes them.
  const first = untrack(() => label)
  const firstStyle = untrack(() => style)
</script>

<button
  data-glass=""
  data-glass-button=""
  data-glass-action-button=""
  data-glass-size={size}
  data-glass-material={material === 'tinted' ? 'tinted' : undefined}
  data-state="idle"
  data-glass-droplet="apart"
  {type}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach made(
    options(),
    (node: HTMLButtonElement, now) => {
      const made = createActionButton(node, {
        ...now,
        onAction: () => onAction(),
        onActionError: (error) => onActionError?.(error),
      })
      made.set(told())
      return made
    },
    (made) => {
      button = made
    },
  )}
  {@attach inlineStyle(style)}
  ><span aria-hidden="true" data-glass-label=""
    ><span data-glass-sizer="">{first}</span><span data-glass-text="">{first}</span></span
  ><span aria-hidden="true" data-glass-spacer=""></span><span aria-hidden="true" data-glass-drop=""
    ><span data-glass-icon=""
      >{#if icon}{@render icon()}{:else}<svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          aria-hidden="true"><path d="M4 12h14" /><path d="m11 5 7 7-7 7" /></svg
        >{/if}</span
    ><span data-glass-spinner=""
      ><svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2.5"
        data-glass-spin=""
        aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.22-8.56" /></svg
      ></span
    ><span data-glass-check=""
      ><svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2.5"
        aria-hidden="true"><path data-glass-draw="" d="M4.5 12.75l6 6 9-13.5" /></svg
      ></span
    ></span
  ><span data-glass-name="">{first}</span><span role="status" data-glass-status=""></span></button
>

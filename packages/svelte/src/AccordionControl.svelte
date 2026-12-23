<script lang="ts">
  import { rootAround } from './accordion.js'
  import type { GlassAccordionControlProps } from './composites.js'
  import GlassButton from './GlassButton.svelte'

  /** The span around a control shows it only while a card is open, and carries its place on the page: `class` and `style` go on it. */
  let {
    label,
    path,
    dimmed = false,
    press,
    onclick,
    children,
    class: className,
    style,
    ref = $bindable(null),
    ...rest
  }: GlassAccordionControlProps & {
    label: string
    /** The icon's path. */
    path: string
    /** There is nowhere to go: a press does nothing. */
    dimmed?: boolean
    press: (button: HTMLButtonElement) => void
  } = $props()

  const accordion = rootAround()
  const shown = $derived((accordion?.value.length ?? 0) > 0)
  const pressed: typeof onclick = (event) => {
    if (dimmed) return
    press(event.currentTarget)
    onclick?.(event)
  }
</script>

<!-- (`aria-disabled`, not `disabled`: a disabled button drops focus to the page when the last step reaches the end.) -->
<span data-glass-accordion-control="" data-shown={shown ? '' : undefined} class={className} {style}
  ><GlassButton
    aria-label={label}
    aria-disabled={dimmed ? true : undefined}
    inert={!shown}
    pull={false}
    onclick={pressed}
    bind:ref
    {...rest}
    >{#if children}{@render children()}{:else}<svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"><path d={path} /></svg
      >{/if}</GlassButton
  ></span
>

<script lang="ts">
  import { createDateReel, type GlassDateReel as DateReel } from '@skylence-ai/liquidglass'
  import { tick } from 'svelte'

  import { made, stable } from './made.svelte.js'
  import type { GlassDateReelProps } from './popups.js'

  /**
   * Date and time reels that turn through one band, after Liquid Glass UI's GlassDateReel. Not glass: a
   * flat band, no canvas, so it is the same with WebGL2 off. Every reel has a number input over it (a
   * spinbutton: arrow keys, Page Up and Down, Home and End, typing, the form, and the screen reader are
   * the browser's), the group takes `aria-label` or `aria-labelledby`. The reels are made in the
   * browser, after hydration, so the server's markup is the same whatever the date and language; every
   * other attribute goes to the outer div.
   */
  let {
    value = $bindable(),
    defaultValue,
    onValueChange,
    mode,
    min,
    max,
    hourCycle,
    locale,
    minuteStep,
    intro,
    disabled,
    readOnly,
    name,
    form,
    ref = $bindable(null),
    ...rest
  }: GlassDateReelProps = $props()

  const setup = stable(() => ({
    mode,
    min,
    max,
    hourCycle,
    locale,
    minuteStep,
    intro,
    disabled,
    readOnly,
    name,
    form,
  }))
  let reels: DateReel | null = null
  // A value from outside turns the reels to it. The same value again leaves them as they are.
  const turn = (): void => {
    if (value !== undefined && reels !== null && reels.value !== value) reels.setValue(value)
  }
  $effect(() => {
    if (value !== undefined) turn()
  })
  const answer = async (next: string): Promise<void> => {
    value = next
    onValueChange?.(next)
    // Its owner may not have taken it: the reels are put right.
    await tick()
    turn()
  }
</script>

<!-- (Made again for a new setting, from the value it shows: a turned reel has written it.) -->
<div
  role="group"
  {...rest}
  data-glass-date-reel=""
  bind:this={ref}
  {@attach made(
    setup(),
    (node, now) =>
      createDateReel(node, { ...now, value: value === undefined ? defaultValue : value, onValueChange: answer }),
    (made) => {
      reels = made
    },
  )}
></div>

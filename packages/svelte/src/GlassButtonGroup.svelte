<script lang="ts">
  import { createButtonGroup, type GlassButtonGroup as ButtonGroup } from '@skylence-ai/liquidglass'
  import { tick, untrack } from 'svelte'

  import { choiceAround, shareChoice } from './button-group.js'
  import type { GlassButtonGroupProps } from './composites.js'
  import { inlineStyle } from './glass.js'
  import { made, stable } from './made.svelte.js'

  /**
   * Related buttons in one body of glass, after Liquid Glass UI's GlassButtonGroup: the items are plain
   * `<button>`s (`GlassButtonGroupItem`) in a body that is a button's glass, so pointing at any of them swells
   * the whole body and a press grows it. The group is a toolbar: one tab stop, and the arrow keys (Home
   * and End too) move between its items. `selection` makes them a choice: `single` is a radio group (the
   * arrow keys pick), `multiple` toggle buttons (`aria-pressed`); use it bound (`bind:value`) or on its own
   * (`defaultValue`), with `onValueChange` to hear of a change. A group that holds other groups keeps them
   * together and apart: it has no body, only space between them, and the toolbar's keys reach all of their
   * items. Its look before the glass draws, and where it cannot, comes from `glass.css`
   * (`data-glass-button-group`). Tinted glass is white unless you give the group a colour.
   */
  let {
    orientation = 'horizontal',
    selection = 'none',
    value = $bindable(),
    defaultValue,
    onValueChange,
    disabled = false,
    loop,
    size = 'md',
    tempo,
    frame = false,
    refraction,
    bevel,
    tint,
    material = 'tinted',
    backdrop,
    live,
    interactive,
    pull,
    tier,
    style,
    children,
    ref = $bindable(null),
    ...rest
  }: GlassButtonGroupProps = $props()

  // The outermost group is the toolbar, the groups in it are its groups.
  const outer = choiceAround()
  outer?.holds()
  let holding = $state(false)
  const bare = $derived(frame || holding)

  const start = untrack(() => defaultValue ?? [])
  const picked = $derived(value ?? start)
  shareChoice({
    get selection() {
      return selection
    },
    get picked() {
      return picked
    },
    get vertical() {
      return orientation === 'vertical'
    },
    holds() {
      holding = true
    },
  })

  const options = stable(() => ({
    orientation,
    selection,
    loop,
    refraction,
    bevel,
    tint,
    material,
    backdrop: backdrop ?? undefined,
    live,
    interactive,
    pull,
    tier,
  }))
  let group: ButtonGroup | null = null
  const tell = (): void => {
    const [now, off] = [[...picked], disabled === true]
    group?.setValue(now)
    group?.setDisabled(off)
  }
  $effect(tell)
  /** A choice its owner refuses leaves the value as it was, so nothing would tell the group. */
  const settle = async (): Promise<void> => {
    await tick()
    tell()
  }
  const firstStyle = untrack(() => style)
</script>

<div
  data-glass={bare ? undefined : ''}
  data-glass-button-group=""
  data-glass-size={size}
  data-glass-orientation={orientation}
  data-glass-tempo={tempo}
  data-glass-material={material === 'tinted' && !bare ? 'tinted' : undefined}
  role={outer === undefined ? (selection === 'single' ? 'radiogroup' : 'toolbar') : 'group'}
  aria-orientation={outer === undefined ? orientation : undefined}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach made(
    options(),
    (node, now) =>
      createButtonGroup(node, {
        ...now,
        value: [...picked],
        disabled: disabled === true,
        onValueChange: (next) => {
          value = next
          onValueChange?.(next)
          void settle()
        },
      }),
    (made) => {
      group = made
    },
  )}
  {@attach inlineStyle(style)}
>
  {@render children?.()}
</div>

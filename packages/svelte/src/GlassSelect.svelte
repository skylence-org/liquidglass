<script lang="ts">
  import { createSelect, groupOptions, type GlassSelect as Select } from '@skylence-ai/liquidglass'
  import { tick, untrack } from 'svelte'

  import { made, stable } from './made.svelte.js'
  import type { GlassSelectOption, GlassSelectProps } from './popups.js'

  /**
   * A select whose list is glass, after Liquid Glass UI's GlassSelect: a native `<select>` underneath (the form, the
   * label, `disabled` and `required` act on it) with a glass button and list in front.
   *
   *     <GlassSelect bind:value={role} label="Role" options={[{ value: 'admin', label: 'Admin' }]} />
   */
  let {
    label,
    options,
    value = $bindable(),
    defaultValue,
    onValueChange,
    placeholder,
    search,
    empty,
    status,
    disabled,
    required,
    name,
    onOpenChange,
    sideOffset,
    tint,
    blur,
    backdrop,
    live,
    tier,
    tempo,
    ref = $bindable(null),
    ...rest
  }: GlassSelectProps = $props()

  const id = $props.id()
  const look = stable(() => ({ search, empty, sideOffset, tint, blur, backdrop: backdrop ?? undefined, live, tier }))
  let select: Select | null = null
  // Whether the list was open when a new look took the select down: the one made again opens with it.
  let open = false
  /** Puts the select at what its owner says, and has the core read it again. (A new tempo leaves an open list open.) */
  const write = (): void => {
    if (ref && value !== undefined && ref.value !== value) ref.value = value
    select?.sync()
    select?.setTempo(tempo)
  }
  $effect(() => {
    // What the list shows, which the core reads from the page, and its tempo: on the first run there is no list yet that asks for them.
    $state.snapshot([options, placeholder, disabled, tempo])
    write()
  })
  const changed = async (event: Event & { currentTarget: HTMLSelectElement }): Promise<void> => {
    const { value: next } = event.currentTarget
    value = next
    onValueChange?.(next)
    // A choice its owner refuses does not stay.
    await tick()
    write()
  }
  // The option it is rendered with chosen: what is chosen after that is the select's. On the page an owner's value is
  // written on the select itself (`write`), so the markup says it on the server only.
  const first = untrack(() =>
    typeof window !== 'undefined' && value !== undefined ? undefined : (value ?? defaultValue ?? ''),
  )
</script>

{#snippet option(of: GlassSelectOption)}<option
    value={of.value}
    disabled={of.disabled === true}
    selected={of.value === first}>{of.label}</option
  >{/snippet}

<div data-glass-select="" {...rest}
  ><label for={id} data-glass-select-name=""
    >{#if typeof label === 'string'}{label}{:else}{@render label()}{/if}</label
  ><select
    {id}
    {name}
    {disabled}
    {required}
    onchange={changed}
    bind:this={ref}
    {@attach made(
      look(),
      (node: HTMLSelectElement, now) => {
        const it = createSelect(node, {
          ...now,
          status: (results) => status?.(results),
          open,
          onOpenChange: (is) => onOpenChange?.(is),
        })
        it.setTempo(tempo)
        return it
      },
      (it) => {
        open = it === null && select?.open === true
        select = it
      },
    )}
    ><option value="" disabled hidden selected={first === ''}>{placeholder ?? ''}</option
    >{#each groupOptions<GlassSelectOption>(options) as entry}{#if 'options' in entry}<optgroup label={entry.label} disabled={entry.disabled === true}
          >{#each entry.options as of}{@render option(of)}{/each}</optgroup
        >{:else}{@render option(entry)}{/if}{/each}</select
  ></div
>

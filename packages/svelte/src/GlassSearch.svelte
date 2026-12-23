<script lang="ts">
  import { SEARCH, SEARCH_HEIGHT, SEARCH_OPTICS } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import type { GlassSearchProps } from './composites.js'
  import Content from './Content.svelte'
  import { keep } from './field.svelte.js'
  import { glass, opticsKey, opticsOfKey } from './glass.js'
  import { SearchMotion } from './search-motion.svelte.js'
  import { SearchState, type SearchRow } from './search.svelte.js'
  import SearchPlaceholder from './SearchPlaceholder.svelte'
  import { tempo as tempoNow } from './tempo.svelte.js'

  /**
   * A search field made of glass, after Liquid Glass UI's GlassSearch: it looks in several layers at once (apps,
   * files, people: whatever you name) and opens into its results, one body of glass throughout. Left empty under
   * focus or the pointer it lets its layers out as droplets at its end; typing melts them back in, ranks what the
   * layers have, and completes the text with the best match (Tab or the right arrow take it). It is a combobox
   * over a native `<input>`: the arrow keys move through the results, Enter runs the highlighted one, Escape
   * empties the field, Backspace in the empty field lets a chosen layer go.
   *
   * The field's width is yours (`class` or `style`: it is 20 rem, at most the room it has, until you say
   * otherwise). Where the glass cannot draw it, `glass.css` gives it a frosted look with round buttons.
   */
  let {
    layers,
    label,
    placeholder,
    name,
    disabled = false,
    onAction,
    layersAfter = 2000,
    arrive = false,
    icon,
    empty = 'No results',
    limit = 50,
    material,
    tint = 0.74,
    blur = 3.5,
    optics,
    tempo,
    backdrop,
    tier,
    query = $bindable(),
    defaultQuery = '',
    onQueryChange,
    layer = $bindable(),
    defaultLayer = null,
    onLayerChange,
    ref = $bindable(null),
    onfocusin,
    onfocusout,
    onpointerenter,
    onpointerleave,
    ...rest
  }: GlassSearchProps = $props()

  const id = $props.id()
  let host = $state<HTMLDivElement | null>(null)
  let input = $state<HTMLInputElement | null>(null)
  const start = untrack(() => ({ query: defaultQuery, layer: defaultLayer }))
  const text = $derived(query ?? start.query)
  const first = untrack(() => text)
  const s = new SearchState({
    layers: () => layers,
    limit: () => limit,
    query: () => text,
    setQuery(next) {
      query = next
      onQueryChange?.(next)
    },
    layer: () => (layer === undefined ? start.layer : layer),
    setLayer(next) {
      layer = next
      onLayerChange?.(next)
    },
    act: (item, from) => onAction?.(item, from),
    input: () => input,
  })
  const m = new SearchMotion(s, {
    layers: () => layers,
    disabled: () => disabled === true,
    layersAfter: () => layersAfter,
    host: () => host,
  })
  const settle = keep(
    () => input,
    () => text,
  )

  const quick = $derived(tempoNow(tempo) === 'quick')
  const time = $derived(quick ? { on: 250, back: 200 } : { on: SEARCH.rowMs, back: SEARCH.rowBackMs })
  const look = $derived(
    opticsKey({ ...SEARCH_OPTICS, ...optics, dark: { ...SEARCH_OPTICS.dark, ...optics?.dark } }),
  )
  const status = $derived(
    s.open && !s.loading ? (s.rows.length === 0 ? 'No results' : `${s.rows.length} results`) : '',
  )
  const optionId = (row: SearchRow): string => `${id}-${row.key}`
  // A press on the field's own glass (not on a button or a result) goes to the text.
  const pressed = (event: PointerEvent): void => {
    const { target } = event
    if (disabled || (target instanceof Element && target.closest('button, input, [role="option"]') !== null)) return
    event.preventDefault()
    input?.focus()
  }
</script>

{#snippet line(row: SearchRow, named: boolean)}<span aria-hidden="true" data-glass-icon=""
    >{@render icon?.(row.layer, row.item)}</span
  ><span data-glass-text=""
    ><span data-glass-label="">{row.item.label}</span>{#if row.item.description !== undefined}<span
        data-glass-description="">{row.item.description}</span
      >{/if}</span
  >{#if named}<span data-glass-layer-name="">{row.layer.label}</span>{/if}{/snippet}

<div
  role="search"
  {...rest}
  bind:this={ref}
  data-glass-search=""
  data-glass-arrive={arrive ? '' : undefined}
  data-disabled={disabled ? '' : undefined}
  data-open={s.open || m.leaving ? '' : undefined}
  onfocusin={(event) => {
    m.focused = true
    onfocusin?.(event)
  }}
  onfocusout={(event) => {
    const { currentTarget, relatedTarget } = event
    if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) m.focused = false
    onfocusout?.(event)
  }}
  onpointerenter={(event) => {
    if (event.pointerType === 'mouse') m.hovered = true
    onpointerenter?.(event)
  }}
  onpointerleave={(event) => {
    m.hovered = false
    onpointerleave?.(event)
  }}
  ><!-- svelte-ignore a11y_no_static_element_interactions (a press here is a press on the input) --><div
    bind:this={host}
    bind:offsetWidth={m.width}
    data-glass=""
    data-glass-field=""
    data-glass-material={material === 'tinted' ? 'tinted' : undefined}
    data-glass-apart={m.apart ? '' : undefined}
    data-glass-tempo={quick ? 'quick' : undefined}
    data-state={s.open ? 'open' : 'closed'}
    style:--glass-search-height={m.goal}
    onpointerdown={pressed}
    {@attach glass({
      kind: 'field',
      material,
      tint,
      blur,
      optics: opticsOfKey(look),
      backdrop,
      tier,
      restHeight: SEARCH_HEIGHT,
    })}
    ><div data-glass-clip=""
      ><div
        data-glass-row=""
        style:padding-inline-end="{m.apart ? m.room + 8 : 14}px"
        style:transition-duration="{m.apart ? time.on : time.back}ms"
        ><svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          data-glass-lens=""><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg
        >{#if s.chosen !== null}<button
            type="button"
            data-glass-chosen=""
            aria-label={s.chosen.label}
            aria-pressed="true"
            {disabled}
            onclick={() => s.pick(null)}>{@render icon?.(s.chosen)}{s.chosen.label}</button
          >{/if}<div data-glass-room=""
          ><input
            bind:this={input}
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded={s.open}
            aria-controls="{id}-list"
            aria-autocomplete="list"
            aria-activedescendant={s.open && s.current !== undefined ? optionId(s.current) : undefined}
            aria-busy={s.loading ? 'true' : undefined}
            {name}
            defaultValue={first}
            {disabled}
            {placeholder}
            autocomplete="off"
            autocorrect="off"
            spellcheck="false"
            enterkeyhint="search"
            oninput={(event) => {
              s.type(event.currentTarget.value)
              void settle()
            }}
            onkeydown={(event) => s.key(event)}
          />{#if placeholder !== undefined}<SearchPlaceholder
              text={placeholder}
              hidden={text !== ''}
            />{/if}{#if s.completion !== '' && s.current !== undefined}<span aria-hidden="true" data-glass-completion=""
              ><span data-glass-typed="">{text}</span><span data-glass-rest="">{s.completion}</span><span
                data-glass-from="">{s.current.layer.label}</span
              ></span
            >{/if}</div
        ><!-- The best match's icon, at the field's end once the field has it back. -->{#if s.open && s.current !== undefined && !m.melting}{#key s.current.key}<span
              aria-hidden="true"
              data-glass-best="">{@render icon?.(s.current.layer, s.current.item)}</span
            >{/key}{/if}</div
      ><div data-glass-body="" bind:offsetHeight={m.bodyHeight}
        >{#if s.open || m.leaving}<div aria-hidden="true" data-glass-rule="" data-glass-fading={s.open ? undefined : ''}
          ></div>{#if m.shown.chips.length > 1}<div data-glass-chips=""
              >{#each m.shown.chips as chip (chip.value)}<button
                  type="button"
                  data-glass-pick=""
                  aria-pressed="false"
                  tabindex={s.open ? 0 : -1}
                  onclick={() => s.pick(chip.value)}>{@render icon?.(chip)}{chip.label}</button
                >{/each}</div
            >{/if}{/if}<div
          role="listbox"
          id="{id}-list"
          aria-label={label}
          data-glass-list=""
          data-filled={s.open && s.rows.length > 0 ? '' : undefined}
          >{#if s.open}{#each s.rows as row (row.key)}<!-- svelte-ignore a11y_click_events_have_key_events (the keys are the input's) --><div
                role="option"
                id={optionId(row)}
                aria-selected={row === s.current}
                aria-disabled={row.item.disabled === true ? 'true' : undefined}
                tabindex={undefined}
                data-glass-item=""
                data-highlighted={row === s.current ? '' : undefined}
                data-disabled={row.item.disabled === true ? '' : undefined}
                onpointermove={() => s.mark(row)}
                onclick={() => s.act(row)}>{@render line(row, m.shown.root)}</div
              >{/each}{/if}</div
        ><!-- Shut over: the same rows as a picture, out of the keyboard's and the reader's way. -->{#if m.leaving && m.shown.rows.length > 0}<div
            aria-hidden="true"
            data-glass-list=""
            data-filled=""
            data-glass-leaving=""
            >{#each m.shown.rows as row, i (row.key)}<div data-glass-item="" data-highlighted={i === 0 ? '' : undefined}
                >{@render line(row, m.shown.root)}</div
              >{/each}</div
          >{/if}{#if s.open && !s.loading && s.rows.length === 0}<div data-glass-empty=""><Content content={empty} /></div
          >{/if}</div
      ></div
    >{#each m.droplets as droplet, i (droplet.value)}{@const from = m.droplets.length - 1 - i}<button
        type="button"
        data-glass-drop=""
        aria-label={droplet.label}
        title={droplet.label}
        aria-pressed="false"
        aria-hidden={m.apart ? undefined : 'true'}
        tabindex={m.apart ? 0 : -1}
        {disabled}
        onclick={() => s.pick(droplet.value)}
        style:inset-inline-end={from === 0 ? '0' : `${from * (SEARCH_HEIGHT + SEARCH.gap)}px`}
        ><span aria-hidden="true" data-glass-fallback=""></span><span aria-hidden="true" data-glass-icon=""
          >{@render icon?.(droplet)}</span
        ></button
      >{/each}</div
  ><div role="status" aria-live="polite" data-glass-sr="">{status}</div></div
>

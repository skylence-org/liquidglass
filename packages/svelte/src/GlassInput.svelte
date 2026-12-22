<script lang="ts">
  import { createInput } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'
  import type { FormEventHandler } from 'svelte/elements'

  import Content from './Content.svelte'
  import { keep } from './field.svelte.js'
  import { inlineStyle } from './glass.js'
  import { made, stable } from './made.svelte.js'
  import type { GlassInputProps } from './types.js'

  /**
   * A text field made of glass, after Liquid Glass UI's GlassInput: a real `<input>` in a pill of
   * glass, so typing, focus, forms (`name`, `type`, `required`), autofill and the accessibility tree
   * are the browser's. Use it bound (`bind:value`) or on its own (`defaultValue`), with
   * `onValueChange` to hear of a change. The glass frosts and bends what lies behind it (a
   * `backdrop`) and leans its light to the pointer; a failed check shakes it. Its look before the
   * glass draws, and where it cannot, comes from `glass.css` (`data-glass-input`). `class` and
   * `style` go to the field, everything else to the input.
   */
  let {
    value = $bindable(),
    defaultValue,
    size = 'md',
    start,
    end,
    clearable = true,
    clearLabel = 'Clear',
    shake,
    tint,
    blur,
    live,
    optics,
    backdrop,
    tier,
    class: className,
    style,
    inputClass,
    oninput,
    onValueChange,
    ref = $bindable(null),
    ...rest
  }: GlassInputProps = $props()

  // `clearable` is not createInput's: a field whose clear button comes back is made again, to find it.
  const options = stable(() => ({
    size,
    backdrop: backdrop ?? undefined,
    live,
    tier,
    tint,
    blur,
    shake,
    optics,
    clearable,
  }))
  const settle = keep(
    () => ref,
    () => value,
  )
  const changed: FormEventHandler<HTMLInputElement> = (event) => {
    const next = event.currentTarget.value
    oninput?.(event)
    value = next
    onValueChange?.(next)
    void settle()
  }
  const first = untrack(() => value ?? defaultValue)
  // The clear button is out from the first paint when there is text to start with.
  const filled = $derived(String(value ?? defaultValue ?? '') !== '')
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstStyle = untrack(() => style)
</script>

<div
  data-glass-input=""
  data-glass-size={size}
  data-filled={clearable && filled ? '' : undefined}
  class={className}
  style={firstStyle}
  {@attach made(options(), (node, { clearable: _, ...given }) => createInput(node, given))}
  {@attach inlineStyle(style)}
>
  {#if start !== undefined}<span data-glass-start=""><Content content={start} /></span>{/if}<input
    type="text"
    {...rest}
    {...inputClass === undefined ? {} : { class: inputClass }}
    defaultValue={first}
    oninput={changed}
    bind:this={ref}
  />{#if end !== undefined}<span data-glass-end=""><Content content={end} /></span>{/if}{#if clearable}<button
      type="button"
      data-glass-clear=""
      data-glass-drop=""
      aria-label={clearLabel}
      aria-hidden={filled ? undefined : 'true'}
      tabindex={filled ? undefined : -1}
      ><svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.25"
        stroke-linecap="round"
        aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg
      ></button
    >{/if}
</div>

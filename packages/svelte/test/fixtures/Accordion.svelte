<script lang="ts">
  import {
    GlassAccordion,
    GlassAccordionClose,
    GlassAccordionContent,
    GlassAccordionItem,
    GlassAccordionList,
    GlassAccordionNext,
    GlassAccordionPrevious,
    GlassAccordionTrigger,
    type GlassAccordionControlProps,
    type GlassAccordionProps,
  } from '../../src/index.ts'

  let {
    value = $bindable(),
    off,
    plain = false,
    previous = {},
    next = {},
    ...rest
  }: Omit<GlassAccordionProps, 'children'> & {
    /** The item that is disabled. */
    off?: string
    /** Items that are given no value. */
    plain?: boolean
    previous?: GlassAccordionControlProps
    next?: GlassAccordionControlProps
  } = $props()
</script>

{#snippet items()}{#each ['One', 'Two', 'Three'] as word (word)}<GlassAccordionItem
      value={plain ? undefined : word.toLowerCase()}
      disabled={word === off}
      ><GlassAccordionTrigger>{word}</GlassAccordionTrigger><GlassAccordionContent
        ><p>{word} content, wider than its label, on a few lines of its own.</p></GlassAccordionContent
      ></GlassAccordionItem
    >{/each}{/snippet}

<GlassAccordion bind:value {...rest}
  >{#if rest.variant === 'tiles'}{@render items()}{:else}<GlassAccordionPrevious
      {...previous}
    /><GlassAccordionNext {...next} /><GlassAccordionList>{@render items()}</GlassAccordionList
    ><GlassAccordionClose />{/if}</GlassAccordion
>

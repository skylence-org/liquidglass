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
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassDialog,
    GlassDialogClose,
    GlassDialogContent,
    GlassDialogFooter,
    GlassDialogTrigger,
    GlassMenu,
    GlassMenuCheckboxItem,
    GlassMenuContent,
    GlassMenuItem,
    GlassMenuRadioGroup,
    GlassMenuRadioItem,
    GlassMenuTrigger,
    GlassPopover,
    GlassPopoverClose,
    GlassPopoverContent,
    GlassPopoverTrigger,
    GlassTabPanel,
    GlassTabs,
    type GlassAccordionControlProps,
    type GlassAccordionItemProps,
    type GlassAccordionProps,
    type GlassButtonGroupItemProps,
    type GlassButtonGroupProps,
    type GlassDialogCloseProps,
    type GlassDialogContentProps,
    type GlassDialogFooterProps,
    type GlassDialogTriggerProps,
    type GlassMenuCheckboxItemProps,
    type GlassMenuContentProps,
    type GlassMenuItemProps,
    type GlassMenuRadioGroupProps,
    type GlassMenuTriggerProps,
    type GlassPopoverCloseProps,
    type GlassPopoverContentProps,
    type GlassPopoverTriggerProps,
    type GlassTabsProps,
  } from '../../src/index.ts'

  /** The components that hold others, each part with the props given for it: the one whose props are there. */
  let {
    accordion,
    group,
    dialog,
    popover,
    menu,
    tabs,
  }: {
    accordion?: { root: GlassAccordionProps; item: GlassAccordionItemProps; control: GlassAccordionControlProps }
    group?: { root: GlassButtonGroupProps; item: GlassButtonGroupItemProps }
    dialog?: {
      trigger: GlassDialogTriggerProps
      content: GlassDialogContentProps
      footer: GlassDialogFooterProps
      close: GlassDialogCloseProps
    }
    popover?: {
      trigger: GlassPopoverTriggerProps
      content: GlassPopoverContentProps
      close: GlassPopoverCloseProps
    }
    menu?: {
      trigger: GlassMenuTriggerProps
      content: GlassMenuContentProps
      item: GlassMenuItemProps
      check: GlassMenuCheckboxItemProps
      radios: GlassMenuRadioGroupProps
    }
    tabs?: GlassTabsProps
  } = $props()
</script>

{#if accordion}<GlassAccordion {...accordion.root}>
    <GlassAccordionPrevious {...accordion.control} />
    <GlassAccordionNext {...accordion.control} />
    <GlassAccordionList>
      <GlassAccordionItem {...accordion.item}>
        <GlassAccordionTrigger>One</GlassAccordionTrigger>
        <GlassAccordionContent>First</GlassAccordionContent>
      </GlassAccordionItem>
    </GlassAccordionList>
    <GlassAccordionClose {...accordion.control} />
  </GlassAccordion>{/if}

{#if group}<GlassButtonGroup {...group.root}>
    <GlassButtonGroupItem {...group.item}>A</GlassButtonGroupItem>
  </GlassButtonGroup>{/if}

{#if dialog}<GlassDialog defaultOpen>
    <GlassDialogTrigger {...dialog.trigger} />
    <GlassDialogContent {...dialog.content}>
      <GlassDialogFooter {...dialog.footer}><GlassDialogClose {...dialog.close} /></GlassDialogFooter>
    </GlassDialogContent>
  </GlassDialog>{/if}

{#if popover}<GlassPopover defaultOpen>
    <GlassPopoverTrigger {...popover.trigger} />
    <GlassPopoverContent {...popover.content}><GlassPopoverClose {...popover.close} /></GlassPopoverContent>
  </GlassPopover>{/if}

{#if menu}<GlassMenu defaultOpen>
    <GlassMenuTrigger {...menu.trigger} />
    <GlassMenuContent {...menu.content}>
      <GlassMenuItem {...menu.item} />
      <GlassMenuCheckboxItem {...menu.check} />
      <GlassMenuRadioGroup {...menu.radios}><GlassMenuRadioItem value="left" /></GlassMenuRadioGroup>
    </GlassMenuContent>
  </GlassMenu>{/if}

{#if tabs}<GlassTabs {...tabs}><GlassTabPanel value="a">A</GlassTabPanel></GlassTabs>{/if}

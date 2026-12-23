<script lang="ts">
  import {
    GlassAccordion,
    GlassAccordionContent,
    GlassAccordionItem,
    GlassAccordionList,
    GlassAccordionTrigger,
    GlassActionButton,
    GlassBadge,
    GlassButton,
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassButtonGroupSeparator,
    GlassCheckbox,
    GlassCounter,
    GlassDateReel,
    GlassDialog,
    GlassDialogClose,
    GlassDialogContent,
    GlassDialogDescription,
    GlassDialogFooter,
    GlassDialogTitle,
    GlassDialogTrigger,
    GlassDropdownMenu,
    GlassDropdownMenuContent,
    GlassDropdownMenuItem,
    GlassDropdownMenuTrigger,
    GlassInput,
    GlassInputError,
    GlassMenu,
    GlassMenuContent,
    GlassMenuItem,
    GlassMenuTrigger,
    GlassPopover,
    GlassPopoverContent,
    GlassPopoverDescription,
    GlassPopoverTitle,
    GlassPopoverTrigger,
    GlassSearch,
    GlassSelect,
    GlassSlider,
    GlassSlideToConfirm,
    GlassTabPanel,
    GlassTabs,
    GlassToaster,
    toast,
  } from '@skylence-ai/liquidglass-svelte'

  import Backdrop from '#lib/Backdrop.svelte'

  let backdrop = $state<HTMLCanvasElement | null>(null)
  let volume = $state(40)
</script>

<svelte:head><title>Components · liquidglass</title></svelte:head>

<h1>Components</h1>
<p class="lede">One of each component that has no page of its own.</p>
<div class="stage parts">
  <Backdrop bind:ref={backdrop} />
  <section>
    <h2>Slider and counter</h2>
    <GlassSlider aria-label="Volume" bind:value={volume} />
    <GlassCounter value={volume} locales="en-US" />
  </section>
  <section>
    <h2>Checkbox</h2>
    <label>
      <GlassCheckbox defaultChecked /> Remember this device
    </label>
  </section>
  <section>
    <h2>Input with an error</h2>
    <form onsubmit={(event) => event.preventDefault()}>
      <div>
        <GlassInput name="email" aria-label="Email" placeholder="Email" required {backdrop} />
        <GlassInputError match="valueMissing" hideAfter={0}>
          Enter your email.
        </GlassInputError>
      </div>
      <GlassButton type="submit" {backdrop}>
        Subscribe
      </GlassButton>
    </form>
  </section>
  <section>
    <h2>Tabs</h2>
    <GlassTabs
      aria-label="Range"
      options={[
        { value: 'day', label: 'Day' },
        { value: 'week', label: 'Week' },
      ]}
    >
      <GlassTabPanel value="day">Today</GlassTabPanel>
      <GlassTabPanel value="week">This week</GlassTabPanel>
    </GlassTabs>
  </section>
  <section>
    <h2>Badge</h2>
    <GlassBadge label="New" />
  </section>
  <section>
    <h2>Accordion</h2>
    <GlassAccordion {backdrop}>
      <GlassAccordionList>
        <GlassAccordionItem value="shipping">
          <GlassAccordionTrigger>Shipping</GlassAccordionTrigger>
          <GlassAccordionContent>Two days.</GlassAccordionContent>
        </GlassAccordionItem>
        <GlassAccordionItem value="returns">
          <GlassAccordionTrigger>Returns</GlassAccordionTrigger>
          <GlassAccordionContent>Thirty days.</GlassAccordionContent>
        </GlassAccordionItem>
      </GlassAccordionList>
    </GlassAccordion>
  </section>
  <section>
    <h2>Action button</h2>
    <GlassActionButton label="Save" successLabel="Saved" onAction={() => Promise.resolve()} {backdrop} />
  </section>
  <section>
    <h2>Button group</h2>
    <GlassButtonGroup selection="single" defaultValue={['left']} aria-label="Alignment" {backdrop}>
      <GlassButtonGroupItem value="left">Left</GlassButtonGroupItem>
      <GlassButtonGroupSeparator />
      <GlassButtonGroupItem value="right">Right</GlassButtonGroupItem>
    </GlassButtonGroup>
  </section>
  <section>
    <h2>Toast</h2>
    <GlassButton {backdrop} onclick={() => toast('Event created')}>
      Show toast
    </GlassButton>
    <GlassToaster />
  </section>
  <section>
    <h2>Dialog</h2>
    <GlassDialog>
      <GlassDialogTrigger {backdrop}>Open dialog</GlassDialogTrigger>
      <GlassDialogContent {backdrop}>
        <GlassDialogTitle>Rename board</GlassDialogTitle>
        <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid">Rename</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  </section>
  <section>
    <h2>Search</h2>
    <GlassSearch
      label="Search"
      {backdrop}
      layers={[{ value: 'people', label: 'People', items: [{ value: 'ada', label: 'Ada Lovelace' }] }]}
    >
      {#snippet icon()}
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0z" />
        </svg>
      {/snippet}
    </GlassSearch>
  </section>
  <section>
    <h2>Popover</h2>
    <GlassPopover>
      <GlassPopoverTrigger {backdrop}>Open popover</GlassPopoverTrigger>
      <GlassPopoverContent {backdrop}>
        <GlassPopoverTitle>Remind me</GlassPopoverTitle>
        <GlassPopoverDescription>About this message.</GlassPopoverDescription>
      </GlassPopoverContent>
    </GlassPopover>
  </section>
  <section>
    <h2>Menu</h2>
    <GlassMenu>
      <GlassMenuTrigger {backdrop}>Open menu</GlassMenuTrigger>
      <GlassMenuContent {backdrop}>
        <GlassMenuItem>Copy</GlassMenuItem>
        <GlassMenuItem>Paste</GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  </section>
  <section>
    <h2>Dropdown menu</h2>
    <GlassDropdownMenu>
      <GlassDropdownMenuTrigger {backdrop}>Open dropdown</GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent {backdrop}>
        <GlassDropdownMenuItem>Rename</GlassDropdownMenuItem>
        <GlassDropdownMenuItem destructive>Delete</GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  </section>
  <section>
    <h2>Select</h2>
    <GlassSelect
      label="Role"
      placeholder="Pick a role"
      {backdrop}
      options={[
        { value: 'admin', label: 'Admin' },
        { value: 'guest', label: 'Guest' },
      ]}
    />
  </section>
  <section>
    <h2>Slide to confirm</h2>
    <GlassSlideToConfirm label="Slide to send" successLabel="Sent" onConfirm={() => Promise.resolve()} />
  </section>
  <section>
    <h2>Date reel</h2>
    <GlassDateReel aria-label="Send at" defaultValue="2026-12-10T09:00" locale="en-US" />
  </section>
</div>

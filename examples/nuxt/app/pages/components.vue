<template>
  <h1>Components</h1>
  <p class="lede">One of each component that has no page of its own.</p>
  <div class="stage parts">
    <canvas :ref="scene.attach" class="backdrop" width="960" height="540" aria-hidden="true" />
    <section>
      <h2>Slider and counter</h2>
      <GlassSlider v-model:value="volume" aria-label="Volume" />
      <GlassCounter :value="volume" locales="en-US" />
    </section>
    <section>
      <h2>Checkbox</h2>
      <label><GlassCheckbox default-checked /> Remember this device</label>
    </section>
    <section>
      <h2>Input with an error</h2>
      <form @submit.prevent>
        <div>
          <GlassInput name="email" aria-label="Email" placeholder="Email" required :backdrop="scene.canvas" />
          <GlassInputError match="valueMissing" :hide-after="0">Enter your email.</GlassInputError>
        </div>
        <GlassButton type="submit" :backdrop="scene.canvas">Subscribe</GlassButton>
      </form>
    </section>
    <section>
      <h2>Tabs</h2>
      <GlassTabs
        aria-label="Range"
        :options="[
          { value: 'day', label: 'Day' },
          { value: 'week', label: 'Week' },
        ]"
      >
        <GlassTabPanel value="day">Today</GlassTabPanel>
        <GlassTabPanel value="week">This week</GlassTabPanel>
      </GlassTabs>
    </section>
    <section>
      <h2>Badge</h2>
      <GlassBadge>New</GlassBadge>
    </section>
    <section>
      <h2>Accordion</h2>
      <GlassAccordion :backdrop="scene.canvas">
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
      <GlassActionButton success-label="Saved" :backdrop="scene.canvas" @action="done">Save</GlassActionButton>
    </section>
    <section>
      <h2>Button group</h2>
      <GlassButtonGroup selection="single" :default-value="['left']" aria-label="Alignment" :backdrop="scene.canvas">
        <GlassButtonGroupItem value="left">Left</GlassButtonGroupItem>
        <GlassButtonGroupSeparator />
        <GlassButtonGroupItem value="right">Right</GlassButtonGroupItem>
      </GlassButtonGroup>
    </section>
    <section>
      <h2>Toast</h2>
      <GlassButton :backdrop="scene.canvas" @click="toast('Event created')">Show toast</GlassButton>
      <GlassToaster />
    </section>
    <section>
      <h2>Dialog</h2>
      <GlassDialog>
        <GlassDialogTrigger :backdrop="scene.canvas">Open dialog</GlassDialogTrigger>
        <GlassDialogContent :backdrop="scene.canvas">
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
        :backdrop="scene.canvas"
        :layers="[{ value: 'people', label: 'People', items: [{ value: 'ada', label: 'Ada Lovelace' }] }]"
      >
        <template #icon>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0z" />
          </svg>
        </template>
      </GlassSearch>
    </section>
    <section>
      <h2>Popover</h2>
      <GlassPopover>
        <GlassPopoverTrigger :backdrop="scene.canvas">Open popover</GlassPopoverTrigger>
        <GlassPopoverContent :backdrop="scene.canvas">
          <GlassPopoverTitle>Remind me</GlassPopoverTitle>
          <GlassPopoverDescription>About this message.</GlassPopoverDescription>
        </GlassPopoverContent>
      </GlassPopover>
    </section>
    <section>
      <h2>Menu</h2>
      <GlassMenu>
        <GlassMenuTrigger :backdrop="scene.canvas">Open menu</GlassMenuTrigger>
        <GlassMenuContent :backdrop="scene.canvas">
          <GlassMenuItem>Copy</GlassMenuItem>
          <GlassMenuItem>Paste</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>
    </section>
    <section>
      <h2>Dropdown menu</h2>
      <GlassDropdownMenu>
        <GlassDropdownMenuTrigger :backdrop="scene.canvas">Open dropdown</GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent :backdrop="scene.canvas">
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
        :backdrop="scene.canvas"
        :options="[
          { value: 'admin', label: 'Admin' },
          { value: 'guest', label: 'Guest' },
        ]"
      />
    </section>
    <section>
      <h2>Slide to confirm</h2>
      <GlassSlideToConfirm success-label="Sent" @confirm="done">Slide to send</GlassSlideToConfirm>
    </section>
    <section>
      <h2>Date reel</h2>
      <GlassDateReel aria-label="Send at" default-value="2026-12-10T09:00" locale="en-US" />
    </section>
  </div>
</template>

<script setup lang="ts">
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
} from '@skylence-ai/liquidglass-vue'

useHead({ title: 'Components · liquidglass' })
const scene = useBackdrop()
const volume = ref(40)
const done = (): Promise<void> => Promise.resolve()
</script>

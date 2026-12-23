import * as react from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'

import * as solid from '../src/index.ts'
import { list, tier } from './same.ts'

const { cases, same } = list()
export { cases }

for (const { root, pane } of [
  { root: {}, pane: {} },
  { root: { tempo: 'quick' }, pane: { side: 'right', align: 'end', id: 'pane' } },
  { root: { defaultOpen: true }, pane: { tint: 0.4, blur: 6, sideOffset: 20, 'aria-label': 'Reminder' } },
  { root: { open: true }, pane: { over: 'center' } },
] as const) {
  const own = 'open' in root
  same(
    'GlassPopover',
    { root, pane },
    () =>
      createElement(
        react.GlassPopover,
        root,
        own
          ? createElement(
              react.GlassPopoverTrigger,
              { asChild: true },
              createElement('button', { id: 'own', type: 'button' }, 'Open'),
            )
          : createElement(react.GlassPopoverTrigger, { id: 't', size: 'sm', tier }, 'Remind me'),
        createElement(
          react.GlassPopoverContent,
          { ...pane, tier, className: 'x' },
          createElement(react.GlassPopoverTitle, { className: 'title' }, 'Remind me'),
          createElement(react.GlassPopoverDescription, null, 'About this message.'),
          createElement(react.GlassPopoverClose, { id: 'hour' }, 'In an hour'),
          createElement(react.GlassPopoverClose, { id: 'last', variant: 'solid', disabled: true }, 'Tomorrow'),
        ),
      ),
    () => (
      <solid.GlassPopover {...root}>
        {own ? (
          <solid.GlassPopoverTrigger as="button" type="button" id="own">
            Open
          </solid.GlassPopoverTrigger>
        ) : (
          <solid.GlassPopoverTrigger id="t" size="sm" tier={tier}>
            Remind me
          </solid.GlassPopoverTrigger>
        )}
        <solid.GlassPopoverContent {...pane} tier={tier} class="x">
          <solid.GlassPopoverTitle class="title">Remind me</solid.GlassPopoverTitle>
          <solid.GlassPopoverDescription>About this message.</solid.GlassPopoverDescription>
          <solid.GlassPopoverClose id="hour">In an hour</solid.GlassPopoverClose>
          <solid.GlassPopoverClose id="last" variant="solid" disabled>
            Tomorrow
          </solid.GlassPopoverClose>
        </solid.GlassPopoverContent>
      </solid.GlassPopover>
    ),
  )
}

for (const { root, pane } of [
  { root: {}, pane: {} },
  { root: { defaultOpen: true, tempo: 'quick' }, pane: { align: 'end', loop: false } },
  { root: { open: true }, pane: { 'aria-label': 'Edit actions' } },
] as const)
  same(
    'GlassMenu',
    { root, pane },
    () =>
      createElement(
        react.GlassMenu,
        root,
        createElement(react.GlassMenuTrigger, { tier }, 'Edit'),
        createElement(
          react.GlassMenuContent,
          { ...pane, tier, className: 'x' },
          createElement(
            react.GlassMenuItem,
            { id: 'copy', value: 'copy' },
            'Copy',
            createElement(react.GlassMenuShortcut, { className: 'keys' }, '⌘C'),
          ),
          createElement(react.GlassMenuItem, { disabled: true, destructive: true }, 'Delete'),
          createElement(react.GlassMenuSeparator),
          createElement(
            react.GlassMenuGroup,
            null,
            createElement(react.GlassMenuLabel, null, 'Style'),
            createElement(react.GlassMenuCheckboxItem, { defaultChecked: true, value: 'bold' }, 'Bold'),
            createElement(react.GlassMenuCheckboxItem, { checked: false, disabled: true }, 'Italic'),
          ),
          createElement(
            react.GlassMenuRadioGroup,
            { defaultValue: 'left' },
            createElement(react.GlassMenuRadioItem, { value: 'left' }, 'Left'),
            createElement(react.GlassMenuRadioItem, { value: 'right', disabled: true }, 'Right'),
          ),
          createElement(
            react.GlassMenuSub,
            null,
            createElement(react.GlassMenuSubTrigger, { disabled: true }, 'Share'),
            createElement(
              react.GlassMenuSubContent,
              { className: 'sub' },
              createElement(react.GlassMenuItem, null, 'Mail'),
            ),
          ),
        ),
      ),
    () => (
      <solid.GlassMenu {...root}>
        <solid.GlassMenuTrigger tier={tier}>Edit</solid.GlassMenuTrigger>
        <solid.GlassMenuContent {...pane} tier={tier} class="x">
          <solid.GlassMenuItem id="copy" value="copy">
            Copy<solid.GlassMenuShortcut class="keys">⌘C</solid.GlassMenuShortcut>
          </solid.GlassMenuItem>
          <solid.GlassMenuItem disabled destructive>
            Delete
          </solid.GlassMenuItem>
          <solid.GlassMenuSeparator />
          <solid.GlassMenuGroup>
            <solid.GlassMenuLabel>Style</solid.GlassMenuLabel>
            <solid.GlassMenuCheckboxItem defaultChecked value="bold">
              Bold
            </solid.GlassMenuCheckboxItem>
            <solid.GlassMenuCheckboxItem checked={false} disabled>
              Italic
            </solid.GlassMenuCheckboxItem>
          </solid.GlassMenuGroup>
          <solid.GlassMenuRadioGroup defaultValue="left">
            <solid.GlassMenuRadioItem value="left">Left</solid.GlassMenuRadioItem>
            <solid.GlassMenuRadioItem value="right" disabled>
              Right
            </solid.GlassMenuRadioItem>
          </solid.GlassMenuRadioGroup>
          <solid.GlassMenuSub>
            <solid.GlassMenuSubTrigger disabled>Share</solid.GlassMenuSubTrigger>
            <solid.GlassMenuSubContent class="sub">
              <solid.GlassMenuItem>Mail</solid.GlassMenuItem>
            </solid.GlassMenuSubContent>
          </solid.GlassMenuSub>
        </solid.GlassMenuContent>
      </solid.GlassMenu>
    ),
  )

for (const root of [
  {},
  { defaultOpen: true },
  { defaultOpen: true, over: 'center' },
  { open: true, over: 'edge' },
] as const)
  same(
    'GlassDropdownMenu',
    root,
    () =>
      createElement(
        react.GlassDropdownMenu,
        root,
        createElement(react.GlassDropdownMenuTrigger, { tier }, 'Options'),
        createElement(
          react.GlassDropdownMenuContent,
          { tier },
          createElement(react.GlassDropdownMenuItem, { id: 'rename' }, 'Rename'),
          createElement(react.GlassDropdownMenuSeparator),
          createElement(react.GlassDropdownMenuItem, { destructive: true }, 'Delete'),
        ),
      ),
    () => (
      <solid.GlassDropdownMenu {...root}>
        <solid.GlassDropdownMenuTrigger tier={tier}>Options</solid.GlassDropdownMenuTrigger>
        <solid.GlassDropdownMenuContent tier={tier}>
          <solid.GlassDropdownMenuItem id="rename">Rename</solid.GlassDropdownMenuItem>
          <solid.GlassDropdownMenuSeparator />
          <solid.GlassDropdownMenuItem destructive>Delete</solid.GlassDropdownMenuItem>
        </solid.GlassDropdownMenuContent>
      </solid.GlassDropdownMenu>
    ),
  )

same(
  'GlassButton with a tempo',
  {},
  () => createElement(react.GlassButton, { tier, tempo: 'quick' }, 'Save'),
  () => (
    <solid.GlassButton tier={tier} tempo="quick">
      Save
    </solid.GlassButton>
  ),
)

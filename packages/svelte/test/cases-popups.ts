import { createElement } from 'react'

import * as react from '../../react/src/index.ts'
import * as svelte from '../src/index.ts'
import Dropdown from './fixtures/Dropdown.svelte'
import Menu from './fixtures/Menu.svelte'
import Popover from './fixtures/Popover.svelte'
import { html, ignore, list, page, tier, type Case } from './same.ts'

const { cases, same } = list()
const r = createElement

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
      r(
        react.GlassPopover,
        root,
        own
          ? r(react.GlassPopoverTrigger, { asChild: true }, r('button', { id: 'own', type: 'button' }, 'Open'))
          : r(react.GlassPopoverTrigger, { id: 't', size: 'sm', tier }, 'Remind me'),
        r(
          react.GlassPopoverContent,
          { ...pane, tier, className: 'x' },
          r(react.GlassPopoverTitle, { className: 'title' }, 'Remind me'),
          r(react.GlassPopoverDescription, null, 'About this message.'),
          r(react.GlassPopoverClose, { id: 'hour' }, 'In an hour'),
          r(react.GlassPopoverClose, { id: 'last', variant: 'solid' }, 'Tomorrow'),
        ),
      ),
    () => page(Popover, { ...root, pane, own }),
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
      r(
        react.GlassMenu,
        root,
        r(react.GlassMenuTrigger, { tier }, 'Edit'),
        r(
          react.GlassMenuContent,
          { ...pane, tier, className: 'x' },
          r(
            react.GlassMenuItem,
            { id: 'copy', value: 'copy' },
            'Copy',
            r(react.GlassMenuShortcut, { className: 'keys' }, '⌘C'),
          ),
          r(react.GlassMenuItem, { disabled: true, destructive: true }, 'Delete'),
          r(react.GlassMenuSeparator),
          r(
            react.GlassMenuGroup,
            null,
            r(react.GlassMenuLabel, null, 'Style'),
            r(react.GlassMenuCheckboxItem, { id: 'bold', defaultChecked: true, value: 'bold' }, 'Bold'),
            r(react.GlassMenuCheckboxItem, { id: 'italic', checked: false, disabled: true }, 'Italic'),
          ),
          r(
            react.GlassMenuRadioGroup,
            { defaultValue: 'left' },
            r(react.GlassMenuRadioItem, { id: 'left', value: 'left' }, 'Left'),
            r(react.GlassMenuRadioItem, { id: 'right', value: 'right' }, 'Right'),
          ),
          r(
            react.GlassMenuSub,
            null,
            r(react.GlassMenuSubTrigger, { id: 'row', disabled: true }, 'Share'),
            r(
              react.GlassMenuSubContent,
              { id: 'sub', className: 'sub' },
              r(react.GlassMenuItem, { id: 'mail' }, 'Mail'),
            ),
          ),
        ),
      ),
    () => page(Menu, { ...root, pane, bold: { defaultChecked: true }, radios: { defaultValue: 'left' } }),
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
      r(
        react.GlassDropdownMenu,
        root,
        r(react.GlassDropdownMenuTrigger, { tier }, 'Options'),
        r(
          react.GlassDropdownMenuContent,
          { tier },
          r(react.GlassDropdownMenuItem, { id: 'rename' }, 'Rename'),
          r(react.GlassDropdownMenuSeparator),
          r(react.GlassDropdownMenuItem, { destructive: true }, 'Delete'),
        ),
      ),
    () => page(Dropdown, root),
  )

const options = [
  { value: 'admin', label: 'Admin' },
  { value: 'viewer', label: 'Viewer', disabled: true },
  { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
  { value: 'owner', label: 'Owner', group: 'Staff' },
  { value: 'editor', label: 'Editor', group: 'Staff' },
]
for (const props of [
  {},
  { placeholder: 'Pick a role', name: 'role', required: true },
  { defaultValue: 'guest', tempo: 'quick' },
  { value: 'admin', disabled: true, sideOffset: 20 },
  { search: 'Search roles', empty: 'No role' },
] as const)
  same(
    'GlassSelect',
    props,
    () => r(react.GlassSelect, { ...props, label: 'Role', options, tier, className: 'x', onValueChange: ignore }),
    () => page(svelte.GlassSelect, { ...props, label: 'Role', options, tier, class: 'x' }),
  )

for (const props of [
  { defaultValue: '2026-12-10T09:00' },
  { defaultValue: '2026-12-10T21:05', hourCycle: 12, minuteStep: 5, name: 'when' },
  { value: '23:45', mode: 'time', disabled: true },
  { defaultValue: '2026-12-10', mode: 'date', locale: 'de-DE', min: '2026-12-05', max: '2027-01-12' },
] as const) {
  const all = { locale: 'en-US', ...props, intro: false, 'aria-label': 'Send at' }
  same(
    'GlassDateReel',
    props,
    () => r(react.GlassDateReel, { ...all, className: 'x', style: { marginLeft: 3 } }),
    () => page(svelte.GlassDateReel, { ...all, class: 'x', style: 'margin-left: 3px' }),
  )
}

for (const props of [
  {},
  { size: 'lg', color: '#ff0000', ink: '#000000', shimmer: false, id: 's' },
  { disabled: true, fill: false, mirror: true, pendingLabel: 'Sending', successLabel: 'Sent' },
] as const)
  same(
    'GlassSlideToConfirm',
    props,
    () =>
      r(react.GlassSlideToConfirm, {
        ...props,
        hint: false,
        tier,
        className: 'x',
        style: { marginLeft: 3 },
        onConfirm: ignore,
        children: 'Slide',
      }),
    () =>
      page(svelte.GlassSlideToConfirm, {
        ...props,
        hint: false,
        tier,
        class: 'x',
        style: 'margin-left: 3px',
        onConfirm: ignore,
        label: 'Slide',
      }),
  )
same(
  'GlassSlideToConfirm with an icon',
  {},
  () =>
    r(react.GlassSlideToConfirm, { hint: false, tier, onConfirm: ignore, icon: r('b', null, '$'), children: 'Slide' }),
  () =>
    page(svelte.GlassSlideToConfirm, { hint: false, tier, onConfirm: ignore, icon: html('<b>$</b>'), label: 'Slide' }),
)
same(
  'GlassButton with a tempo',
  {},
  () => r(react.GlassButton, { tier, tempo: 'quick' }),
  () => page(svelte.GlassButton, { tier, tempo: 'quick' }),
)

export const POPUPS: readonly Case[] = cases

import * as react from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'
import { h } from 'vue'
import { afterAll, beforeAll, describe, vi } from 'vite-plus/test'

import * as vue from '../src/index.ts'
import { alike, r } from './alike.ts'
import { styled } from './support.ts'

const ignore = (): void => {}
const tier = 'css'

beforeAll(async () => {
  await styled()
})

describe('GlassPopover next to the React one', () => {
  const cases = [
    { root: {}, pane: {} },
    { root: { tempo: 'quick' }, pane: { side: 'right', align: 'end', id: 'own' } },
    { root: { defaultOpen: true }, pane: { tint: 0.4, blur: 6, sideOffset: 20, 'aria-label': 'Reminder' } },
    { root: { open: true }, pane: { over: 'center' } },
  ] as const
  for (const { root, pane } of cases)
    alike(
      JSON.stringify({ root, pane }),
      () =>
        r(
          react.GlassPopover,
          root,
          r(react.GlassPopoverTrigger, { id: 't', size: 'sm', tier }, 'Remind me'),
          r(
            react.GlassPopoverContent,
            { ...pane, tier, className: 'x' },
            r(react.GlassPopoverTitle, { className: 'title' }, 'Remind me'),
            r(react.GlassPopoverDescription, {}, 'About this message.'),
            r(react.GlassPopoverClose, { id: 'c' }, 'Tomorrow'),
            r(react.GlassPopoverClose, { variant: 'solid', disabled: true }, 'In an hour'),
          ),
        ),
      () =>
        h(vue.GlassPopover, root, () => [
          h(vue.GlassPopoverTrigger, { id: 't', size: 'sm', tier }, () => 'Remind me'),
          h(vue.GlassPopoverContent, { ...pane, tier, class: 'x' }, () => [
            h(vue.GlassPopoverTitle, { class: 'title' }, () => 'Remind me'),
            h(vue.GlassPopoverDescription, () => 'About this message.'),
            h(vue.GlassPopoverClose, { id: 'c' }, () => 'Tomorrow'),
            h(vue.GlassPopoverClose, { variant: 'solid', disabled: true }, () => 'In an hour'),
          ]),
        ]),
    )
  alike(
    'asChild',
    () =>
      r(
        react.GlassPopover,
        {},
        r(react.GlassPopoverTrigger, { asChild: true }, createElement('button', { id: 'own', type: 'button' }, 'Open')),
        r(react.GlassPopoverContent, { tier }, 'Pane'),
      ),
    () =>
      h(vue.GlassPopover, () => [
        h(vue.GlassPopoverTrigger, { asChild: true }, () => h('button', { id: 'own', type: 'button' }, 'Open')),
        h(vue.GlassPopoverContent, { tier }, () => 'Pane'),
      ]),
  )
})

describe('GlassMenu next to the React one', () => {
  const cases = [
    { root: {}, pane: {} },
    { root: { defaultOpen: true, tempo: 'quick' }, pane: { align: 'end', loop: false } },
    { root: { open: true }, pane: { 'aria-label': 'Edit actions' } },
  ] as const
  for (const { root, pane } of cases)
    alike(
      JSON.stringify({ root, pane }),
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
            r(react.GlassMenuSeparator, {}),
            r(
              react.GlassMenuGroup,
              {},
              r(react.GlassMenuLabel, {}, 'Style'),
              r(react.GlassMenuCheckboxItem, { defaultChecked: true, value: 'bold' }, 'Bold'),
              r(react.GlassMenuCheckboxItem, { checked: false, disabled: true }, 'Italic'),
            ),
            r(
              react.GlassMenuRadioGroup,
              { defaultValue: 'left' },
              r(react.GlassMenuRadioItem, { value: 'left' }, 'Left'),
              r(react.GlassMenuRadioItem, { value: 'right', disabled: true }, 'Right'),
            ),
            r(
              react.GlassMenuSub,
              {},
              r(react.GlassMenuSubTrigger, { disabled: true }, 'Share'),
              r(react.GlassMenuSubContent, { className: 'sub' }, r(react.GlassMenuItem, {}, 'Mail')),
            ),
          ),
        ),
      () =>
        h(vue.GlassMenu, root, () => [
          h(vue.GlassMenuTrigger, { tier }, () => 'Edit'),
          h(vue.GlassMenuContent, { ...pane, tier, class: 'x' }, () => [
            h(vue.GlassMenuItem, { id: 'copy', value: 'copy' }, () => [
              'Copy',
              h(vue.GlassMenuShortcut, { class: 'keys' }, () => '⌘C'),
            ]),
            h(vue.GlassMenuItem, { disabled: true, destructive: true }, () => 'Delete'),
            h(vue.GlassMenuSeparator),
            h(vue.GlassMenuGroup, () => [
              h(vue.GlassMenuLabel, () => 'Style'),
              h(vue.GlassMenuCheckboxItem, { defaultChecked: true, value: 'bold' }, () => 'Bold'),
              h(vue.GlassMenuCheckboxItem, { checked: false, disabled: true }, () => 'Italic'),
            ]),
            h(vue.GlassMenuRadioGroup, { defaultValue: 'left' }, () => [
              h(vue.GlassMenuRadioItem, { value: 'left' }, () => 'Left'),
              h(vue.GlassMenuRadioItem, { value: 'right', disabled: true }, () => 'Right'),
            ]),
            h(vue.GlassMenuSub, () => [
              h(vue.GlassMenuSubTrigger, { disabled: true }, () => 'Share'),
              h(vue.GlassMenuSubContent, { class: 'sub' }, () => h(vue.GlassMenuItem, () => 'Mail')),
            ]),
          ]),
        ]),
    )
})

describe('GlassDropdownMenu next to the React one', () => {
  const cases = [
    {},
    { defaultOpen: true },
    { defaultOpen: true, over: 'center' },
    { open: true, over: 'edge' },
  ] as const
  for (const root of cases)
    alike(
      JSON.stringify(root),
      () =>
        r(
          react.GlassDropdownMenu,
          root,
          r(react.GlassDropdownMenuTrigger, { tier }, 'Options'),
          r(
            react.GlassDropdownMenuContent,
            { tier },
            r(react.GlassDropdownMenuItem, {}, 'Rename'),
            r(react.GlassDropdownMenuSeparator, {}),
            r(react.GlassDropdownMenuItem, { destructive: true }, 'Delete'),
          ),
        ),
      () =>
        h(vue.GlassDropdownMenu, root, () => [
          h(vue.GlassDropdownMenuTrigger, { tier }, () => 'Options'),
          h(vue.GlassDropdownMenuContent, { tier }, () => [
            h(vue.GlassDropdownMenuItem, () => 'Rename'),
            h(vue.GlassDropdownMenuSeparator),
            h(vue.GlassDropdownMenuItem, { destructive: true }, () => 'Delete'),
          ]),
        ]),
    )
})

describe('GlassSelect next to the React one', () => {
  const options = [
    { value: 'admin', label: 'Admin' },
    { value: 'viewer', label: 'Viewer', disabled: true },
    { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
    { value: 'owner', label: 'Owner', group: 'Staff' },
    { value: 'editor', label: 'Editor', group: 'Staff' },
  ]
  const cases = [
    {},
    { placeholder: 'Pick a role', name: 'role', required: true },
    { defaultValue: 'guest', tempo: 'quick' },
    { value: 'admin', disabled: true, sideOffset: 20 },
    { search: 'Search roles', empty: 'No role' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => r(react.GlassSelect, { ...props, label: 'Role', options, tier, className: 'x', onValueChange: ignore }),
      () => h(vue.GlassSelect, { ...props, label: 'Role', options, tier, class: 'x', onValueChange: ignore }),
    )
})

describe('GlassDateReel next to the React one', () => {
  const cases = [
    { defaultValue: '2026-12-10T09:00' },
    { defaultValue: '2026-12-10T21:05', hourCycle: 12, minuteStep: 5, name: 'when' },
    { value: '23:45', mode: 'time', disabled: true },
    { defaultValue: '2026-12-10', mode: 'date', locale: 'de-DE', min: '2026-12-05', max: '2027-01-12' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () =>
        r(react.GlassDateReel, { locale: 'en-US', ...props, intro: false, 'aria-label': 'Send at', className: 'x' }),
      () => h(vue.GlassDateReel, { locale: 'en-US', ...props, intro: false, 'aria-label': 'Send at', class: 'x' }),
    )
})

describe('GlassSlideToConfirm next to the React one', () => {
  // Without WebGL2: its glass comes on when its painter has loaded, sooner for the second of the two, and is no part of
  // the markup either makes.
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(OffscreenCanvas.prototype, 'getContext').mockReturnValue(null)
  })
  afterAll(() => {
    vi.restoreAllMocks()
  })
  const cases = [
    {},
    { size: 'lg', color: '#ff0000', ink: '#000000', shimmer: false, id: 's' },
    { disabled: true, fill: false, mirror: true, pendingLabel: 'Sending', successLabel: 'Sent' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => r(react.GlassSlideToConfirm, { ...props, hint: false, tier, className: 'x', onConfirm: ignore }, 'Slide'),
      () => h(vue.GlassSlideToConfirm, { ...props, hint: false, tier, class: 'x', onConfirm: ignore }, () => 'Slide'),
    )
  alike(
    'with an icon of its own',
    () => r(react.GlassSlideToConfirm, { hint: false, tier, onConfirm: ignore, icon: createElement('b') }, 'Slide'),
    () =>
      h(
        vue.GlassSlideToConfirm,
        { hint: false, tier, onConfirm: ignore },
        { default: () => 'Slide', icon: () => h('b') },
      ),
  )
})

describe('GlassButton with a tempo next to the React one', () => {
  alike(
    'quick',
    () => r(react.GlassButton, { tier, tempo: 'quick' }, 'Save'),
    () => h(vue.GlassButton, { tier, tempo: 'quick' }, () => 'Save'),
  )
})

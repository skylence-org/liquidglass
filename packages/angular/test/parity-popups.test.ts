import * as angular from '@skylence-ai/liquidglass-angular'
import * as react from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'
import { beforeAll } from 'vite-plus/test'

import { alike, bind, list } from './alike.ts'
import { loadGlassCss } from './helpers.ts'

beforeAll(loadGlassCss)

const { cases, same } = list()
const tier = 'css'
/** The props of a root and of its content as one list of props, for `bind`. */
const inputs = (props: object, name: string): string => bind(props).replaceAll("p['", `p['${name}']['`)

for (const { root, pane } of [
  { root: {}, pane: {} },
  { root: { tempo: 'quick' }, pane: { side: 'right', align: 'end', id: 'pane' } },
  { root: { defaultOpen: true }, pane: { tint: 0.4, blur: 6, sideOffset: 20 } },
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
          { ...pane, tier, className: 'x', 'aria-label': 'Reminder' },
          createElement(react.GlassPopoverTitle, { className: 'title' }, 'Remind me'),
          createElement(react.GlassPopoverDescription, null, 'About this message.'),
          createElement(react.GlassPopoverClose, { id: 'hour' }, 'In an hour'),
          createElement(react.GlassPopoverClose, { id: 'last', variant: 'solid', disabled: true }, 'Tomorrow'),
        ),
      ),
    `<ng-container lgGlassPopover ${inputs(root, 'root')}>
      ${
        own
          ? '<button lgGlassPopoverTrigger type="button" id="own">Open</button>'
          : `<button lgGlassButton lgGlassPopoverTrigger id="t" [size]="'sm'" [tier]="'css'">Remind me</button>`
      }
      <div lgGlassPopoverContent ${inputs(pane, 'pane')} tier="css" class="x" aria-label="Reminder">
        <h2 lgGlassPopoverTitle class="title">Remind me</h2>
        <p lgGlassPopoverDescription>About this message.</p>
        <button lgGlassPopoverClose id="hour">In an hour</button>
        <button lgGlassPopoverClose id="last" variant="solid" disabled>Tomorrow</button>
      </div>
    </ng-container>`,
  )
}

for (const { root, pane } of [
  { root: {}, pane: {} },
  { root: { defaultOpen: true, tempo: 'quick' }, pane: { align: 'end', loop: false } },
  { root: { open: true }, pane: { tint: 0.4 } },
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
    `<ng-container lgGlassMenu ${inputs(root, 'root')}>
      <button lgGlassButton lgGlassMenuTrigger [tier]="'css'">Edit</button>
      <div lgGlassMenuContent ${inputs(pane, 'pane')} tier="css" class="x">
        <button lgGlassMenuItem id="copy" value="copy">Copy<span lgGlassMenuShortcut class="keys">⌘C</span></button>
        <button lgGlassMenuItem disabled destructive>Delete</button>
        <div lgGlassMenuSeparator></div>
        <div lgGlassMenuGroup>
          <div lgGlassMenuLabel>Style</div>
          <button lgGlassMenuCheckboxItem [defaultChecked]="true" value="bold">Bold</button>
          <button lgGlassMenuCheckboxItem [checked]="false" disabled>Italic</button>
        </div>
        <div lgGlassMenuRadioGroup [defaultValue]="'left'">
          <button lgGlassMenuRadioItem value="left">Left</button>
          <button lgGlassMenuRadioItem value="right" disabled>Right</button>
        </div>
        <div lgGlassMenuSub>
          <button lgGlassMenuSubTrigger disabled>Share</button>
          <div lgGlassMenuSubContent class="sub"><button lgGlassMenuItem>Mail</button></div>
        </div>
      </div>
    </ng-container>`,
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
    `<ng-container lgGlassDropdownMenu ${bind(root)}>
      <button lgGlassButton lgGlassDropdownMenuTrigger [tier]="'css'">Options</button>
      <div lgGlassDropdownMenuContent tier="css">
        <button lgGlassDropdownMenuItem id="rename">Rename</button>
        <div lgGlassDropdownMenuSeparator></div>
        <button lgGlassDropdownMenuItem destructive>Delete</button>
      </div>
    </ng-container>`,
  )

same(
  'GlassButton with a tempo',
  {},
  () => createElement(react.GlassButton, { tier, tempo: 'quick' }, 'Save'),
  `<button lgGlassButton [tier]="'css'" [tempo]="'quick'">Save</button>`,
)

alike(cases, [
  angular.GlassButton,
  angular.GlassDropdownMenuContent,
  angular.GlassMenu,
  angular.GlassMenuCheckboxItem,
  angular.GlassMenuContent,
  angular.GlassMenuGroup,
  angular.GlassMenuItem,
  angular.GlassMenuLabel,
  angular.GlassMenuRadioGroup,
  angular.GlassMenuRadioItem,
  angular.GlassMenuSeparator,
  angular.GlassMenuShortcut,
  angular.GlassMenuSub,
  angular.GlassMenuSubContent,
  angular.GlassMenuSubTrigger,
  angular.GlassMenuTrigger,
  angular.GlassPopover,
  angular.GlassPopoverClose,
  angular.GlassPopoverContent,
  angular.GlassPopoverDescription,
  angular.GlassPopoverTitle,
  angular.GlassPopoverTrigger,
])

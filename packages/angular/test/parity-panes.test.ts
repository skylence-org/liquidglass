import * as angular from '@skylence-ai/liquidglass-angular'
import * as react from '@skylence-ai/liquidglass-react'
import { createElement, Fragment, type ReactNode } from 'react'
import { beforeAll } from 'vite-plus/test'

import { alike, bind, list } from './alike.ts'
import { loadGlassCss } from './helpers.ts'

beforeAll(loadGlassCss)

const { cases, same } = list()
const tier = 'css'

/** A dialog and its trigger: `own` is a trigger that is a button of the page's. */
const reactDialog = (root: Omit<react.GlassDialogProps, 'children'>, inline: boolean, own: boolean): ReactNode =>
  createElement(
    react.GlassDialog,
    root,
    own
      ? createElement(
          react.GlassDialogTrigger,
          { asChild: true },
          createElement('button', { id: 't', type: 'button' }, 'Rename'),
        )
      : createElement(react.GlassDialogTrigger, { id: 't' }, 'Rename'),
    createElement(
      react.GlassDialogContent,
      { tier, inline, className: 'x', style: { marginLeft: 3 } },
      createElement(react.GlassDialogIcon, null, '!'),
      createElement(react.GlassDialogTitle, null, 'Rename Board'),
      createElement(react.GlassDialogDescription, null, 'Everyone on the team will see the new name.'),
      createElement(
        react.GlassDialogFooter,
        { stack: inline },
        createElement(react.GlassDialogClose, { value: 'cancel' }, 'Cancel'),
        createElement(react.GlassDialogClose, { variant: 'solid', value: 'save' }, 'Save'),
      ),
    ),
  )
const dialog = (root: object, inline: boolean, own: boolean): string => `<ng-container lgGlassDialog ${bind(root)}>
    <button ${own ? 'type="button"' : 'lgGlassButton'} lgGlassDialogTrigger id="t">Rename</button>
    <dialog lgGlassDialogContent tier="css" [inline]="${inline}" class="x" style="margin-left: 3px">
      <div lgGlassDialogIcon>!</div>
      <h2 lgGlassDialogTitle>Rename Board</h2>
      <p lgGlassDialogDescription>Everyone on the team will see the new name.</p>
      <div lgGlassDialogFooter [stack]="${inline}">
        <button lgGlassDialogClose value="cancel">Cancel</button>
        <button lgGlassDialogClose variant="solid" value="save">Save</button>
      </div>
    </dialog>
  </ng-container>`

const dialogs: { root: Omit<react.GlassDialogProps, 'children'>; inline?: boolean; own?: boolean }[] = [
  { root: {} },
  { root: { defaultOpen: true } },
  { root: { alert: true }, own: true },
  { root: { modal: 'trap-focus' }, inline: true },
]
for (const { root, inline = false, own = false } of dialogs)
  same('GlassDialog', root, () => reactDialog(root, inline, own), dialog(root, inline, own))

// A dialog beside the page. React renders it in the body, from the browser only: nothing on the server, nothing in
// place. An Angular component cannot leave its place in the template, so the closed `<dialog>` stands there (and in the
// server's markup, shown to nobody), and the glass package moves it to the body for as long as it is open.
cases.push({
  name: 'GlassDialog beside the page, but for its closed <dialog> in place',
  react: () => reactDialog({ modal: false }, false, false),
  template: dialog({ modal: false }, false, false),
  fields: { p: { modal: false } },
  besides: 'dialog',
})

const found = [
  { value: 'notes', label: 'Notes', description: 'Every note' },
  { value: 'mail', label: 'Mail', disabled: true },
]
const files = [{ value: 'n', label: 'notes.txt' }]
const icon = (name: string): ReactNode => createElement('i', null, name)
for (const props of [
  {},
  { placeholder: 'Search', name: 'q', arrive: true, id: 'f', tempo: 'quick' },
  { defaultQuery: 'not', placeholder: 'Search' },
  { query: 'zzz', empty: 'Nothing' },
  { layer: 'files', disabled: true, material: 'tinted' },
] as const)
  same(
    'GlassSearch',
    props,
    () =>
      createElement(react.GlassSearch, {
        ...props,
        layers: [
          { value: 'apps', label: 'Apps', items: found, icon: icon('apps') },
          { value: 'files', label: 'Files', items: files, icon: icon('files') },
        ],
        label: 'Search',
        tier,
        className: 'x',
        style: { marginLeft: 3 },
      }),
    `<ng-template #a><i>apps</i></ng-template><ng-template #f><i>files</i></ng-template>
      <div lgGlassSearch ${bind(props)} label="Search" tier="css" class="x" style="margin-left: 3px"
        [layers]="[
          { value: 'apps', label: 'Apps', items: found, icon: a },
          { value: 'files', label: 'Files', items: files, icon: f },
        ]"></div>`,
    { found, files },
  )

same(
  'GlassToaster, nothing in place',
  {},
  () => createElement(Fragment, null, createElement('p', null, 'The page'), createElement(react.GlassToaster)),
  '<p>The page</p><ng-container lgGlassToaster />',
)

alike(cases, [
  angular.GlassButton,
  angular.GlassDialog,
  angular.GlassDialogClose,
  angular.GlassDialogContent,
  angular.GlassDialogDescription,
  angular.GlassDialogFooter,
  angular.GlassDialogIcon,
  angular.GlassDialogTitle,
  angular.GlassDialogTrigger,
  angular.GlassSearch,
  angular.GlassToaster,
])

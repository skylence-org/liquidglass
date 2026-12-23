import * as react from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'

import * as solid from '../src/index.ts'
import { list, tier } from './same.ts'

const { cases, same } = list()
export { cases }

for (const props of [
  {},
  { defaultOpen: true },
  { alert: true },
  { modal: 'trap-focus', inline: true, stack: true },
  { modal: false },
] as (solid.GlassDialogProps & { inline?: boolean; stack?: boolean; children?: never })[]) {
  const { inline, stack, ...root } = props
  const own = root.alert === true
  same(
    'GlassDialog',
    props,
    () =>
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
            { stack },
            createElement(react.GlassDialogClose, { value: 'cancel' }, 'Cancel'),
            createElement(react.GlassDialogClose, { variant: 'solid', value: 'save' }, 'Save'),
          ),
        ),
      ),
    () => (
      <solid.GlassDialog {...root}>
        <solid.GlassDialogTrigger id="t" {...(own ? { as: 'button', type: 'button' } : {})}>
          Rename
        </solid.GlassDialogTrigger>
        <solid.GlassDialogContent tier={tier} inline={inline} class="x" style={{ 'margin-left': '3px' }}>
          <solid.GlassDialogIcon>!</solid.GlassDialogIcon>
          <solid.GlassDialogTitle>Rename Board</solid.GlassDialogTitle>
          <solid.GlassDialogDescription>Everyone on the team will see the new name.</solid.GlassDialogDescription>
          <solid.GlassDialogFooter stack={stack}>
            <solid.GlassDialogClose value="cancel">Cancel</solid.GlassDialogClose>
            <solid.GlassDialogClose variant="solid" value="save">
              Save
            </solid.GlassDialogClose>
          </solid.GlassDialogFooter>
        </solid.GlassDialogContent>
      </solid.GlassDialog>
    ),
  )
}

const found = [
  { value: 'notes', label: 'Notes', description: 'Every note' },
  { value: 'mail', label: 'Mail', disabled: true },
]
const layers = [
  { value: 'apps', label: 'Apps', items: found },
  { value: 'files', label: 'Files', items: [{ value: 'n', label: 'notes.txt' }] },
]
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
        layers: layers.map(({ value, label, items }) => ({
          value,
          label,
          items,
          icon: createElement('i', null, value),
        })),
        label: 'Search',
        tier,
        className: 'x',
        style: { marginLeft: 3 },
      }),
    () => (
      <solid.GlassSearch
        {...props}
        layers={layers.map(({ value, label, items }) => ({ value, label, items, icon: () => <i>{value}</i> }))}
        label="Search"
        tier={tier}
        class="x"
        style={{ 'margin-left': '3px' }}
      />
    ),
  )

same(
  'GlassToaster, nothing in place',
  {},
  () => createElement(react.GlassToaster),
  () => <solid.GlassToaster />,
)

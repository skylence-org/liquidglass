import * as react from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'
import { h } from 'vue'
import { beforeAll, describe } from 'vite-plus/test'

import * as vue from '../src/index.ts'
import { alike, r } from './alike.ts'
import { styled } from './support.ts'

const ignore = (): void => {}
const tier = 'css'
const WORDS = ['One', 'Two', 'Three']

beforeAll(async () => {
  await styled()
})

describe('GlassAccordion next to the React one', () => {
  const cases = [
    {},
    { multiple: true, defaultValue: ['one', 'three'], tint: 0.4, blur: 6 },
    { value: ['two'], tempo: 'quick', collapsible: false },
  ] as const
  for (const props of cases) {
    const { value, defaultValue, ...rest } = { value: undefined, defaultValue: undefined, ...props }
    const kept = {
      ...rest,
      ...(value === undefined ? {} : { value: [...value] }),
      ...(defaultValue === undefined ? {} : { defaultValue: [...defaultValue] }),
    }
    alike(
      `pills ${JSON.stringify(props)}`,
      () =>
        r(
          react.GlassAccordion,
          { ...kept, tier, id: 'a', className: 'x' },
          r(react.GlassAccordionPrevious, { className: 'up' }),
          r(react.GlassAccordionNext, { size: 'sm' }),
          r(
            react.GlassAccordionList,
            {},
            WORDS.map((word) =>
              r(
                react.GlassAccordionItem,
                { key: word, value: word.toLowerCase(), disabled: word === 'Two' },
                r(react.GlassAccordionTrigger, {}, word),
                r(react.GlassAccordionContent, {}, createElement('p', null, word)),
              ),
            ),
          ),
          r(react.GlassAccordionClose, { style: { top: 7 } }),
        ),
      () =>
        h(vue.GlassAccordion, { ...kept, tier, id: 'a', class: 'x' }, () => [
          h(vue.GlassAccordionPrevious, { class: 'up' }),
          h(vue.GlassAccordionNext, { size: 'sm' }),
          h(vue.GlassAccordionList, () =>
            WORDS.map((word) =>
              h(vue.GlassAccordionItem, { key: word, value: word.toLowerCase(), disabled: word === 'Two' }, () => [
                h(vue.GlassAccordionTrigger, () => word),
                h(vue.GlassAccordionContent, () => h('p', word)),
              ]),
            ),
          ),
          h(vue.GlassAccordionClose, { style: { top: '7px' } }),
        ]),
    )
  }
  alike(
    'tiles, with no value of their own',
    () =>
      r(
        react.GlassAccordion,
        { variant: 'tiles', tier },
        WORDS.map((word) =>
          r(
            react.GlassAccordionItem,
            { key: word },
            r(react.GlassAccordionTrigger, { className: 't' }, word),
            r(react.GlassAccordionContent, { className: 'c' }, word),
          ),
        ),
      ),
    () =>
      h(vue.GlassAccordion, { variant: 'tiles', tier }, () =>
        WORDS.map((word) =>
          h(vue.GlassAccordionItem, { key: word }, () => [
            h(vue.GlassAccordionTrigger, { class: 't' }, () => word),
            h(vue.GlassAccordionContent, { class: 'c' }, () => word),
          ]),
        ),
      ),
  )
})

describe('GlassActionButton next to the React one', () => {
  const cases = [
    {},
    { size: 'lg', material: 'tinted', id: 'b', disabled: true, style: { color: 'red' } },
    { size: 'sm', pendingLabel: 'Saving', successLabel: 'Saved', errorLabel: 'Failed', type: 'submit', name: 'go' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => r(react.GlassActionButton, { ...props, tier, className: 'x', onAction: ignore }, 'Save'),
      () => h(vue.GlassActionButton, { ...props, tier, class: 'x', onAction: ignore }, () => 'Save'),
    )
  alike(
    'with an icon of its own',
    () => r(react.GlassActionButton, { tier, onAction: ignore, icon: createElement('i', { id: 'own' }) }, 'Save'),
    () =>
      h(
        vue.GlassActionButton,
        { tier, onAction: ignore },
        { default: () => 'Save', icon: () => h('i', { id: 'own' }) },
      ),
  )
})

describe('GlassButtonGroup next to the React one', () => {
  const cases = [
    {},
    { selection: 'single', defaultValue: ['b'], size: 'sm', material: 'clear', 'aria-label': 'Align' },
    { selection: 'multiple', value: ['a', 'b'], orientation: 'vertical', tempo: 'quick', id: 'g' },
    { disabled: true, size: 'lg' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () =>
        r(
          react.GlassButtonGroup,
          { ...props, tier, className: 'x' },
          r(react.GlassButtonGroupItem, { value: 'a', reveal: 'Back' }, createElement('svg')),
          r(react.GlassButtonGroupSeparator, {}),
          r(react.GlassButtonGroupItem, { value: 'b', className: 'y' }, 'B'),
          r(react.GlassButtonGroupText, {}, '3'),
        ),
      () =>
        h(vue.GlassButtonGroup, { ...props, tier, class: 'x' }, () => [
          h(vue.GlassButtonGroupItem, { value: 'a', reveal: 'Back' }, () => h('svg')),
          h(vue.GlassButtonGroupSeparator),
          h(vue.GlassButtonGroupItem, { value: 'b', class: 'y' }, () => 'B'),
          h(vue.GlassButtonGroupText, () => '3'),
        ]),
    )
  alike(
    'a group of groups',
    () =>
      r(
        react.GlassButtonGroup,
        { tier },
        ['a', 'b'].map((value) =>
          r(react.GlassButtonGroup, { key: value, tier }, r(react.GlassButtonGroupItem, { value }, value)),
        ),
      ),
    () =>
      h(vue.GlassButtonGroup, { tier }, () =>
        ['a', 'b'].map((value) =>
          h(vue.GlassButtonGroup, { key: value, tier }, () => h(vue.GlassButtonGroupItem, { value }, () => value)),
        ),
      ),
  )
})

describe('GlassDialog next to the React one', () => {
  const cases = [
    { root: {}, pane: {} },
    { root: { alert: true }, pane: { dim: 0.5, className: 'w' } },
    { root: { defaultOpen: true }, pane: { tint: 0.4, blur: 6 } },
    { root: { defaultOpen: true, modal: 'trap-focus' }, pane: { inline: true } },
  ] as const
  for (const { root, pane } of cases) {
    const { className, ...rest } = { className: undefined, ...pane }
    alike(
      JSON.stringify({ root, pane }),
      () =>
        r(
          react.GlassDialog,
          root,
          r(react.GlassDialogTrigger, { id: 't', size: 'sm', tier }, 'Rename'),
          r(
            react.GlassDialogContent,
            { ...pane, tier },
            r(react.GlassDialogIcon, {}, createElement('i')),
            r(react.GlassDialogTitle, {}, 'Rename Board'),
            r(react.GlassDialogDescription, {}, 'Everyone will see it.'),
            r(
              react.GlassDialogFooter,
              { stack: true },
              r(react.GlassDialogClose, { value: 'cancel' }, 'Cancel'),
              r(react.GlassDialogClose, { variant: 'solid', type: 'submit', className: 'y' }, 'Save'),
            ),
          ),
        ),
      () =>
        h(vue.GlassDialog, root, () => [
          h(vue.GlassDialogTrigger, { id: 't', size: 'sm', tier }, () => 'Rename'),
          h(vue.GlassDialogContent, { ...rest, class: className, tier }, () => [
            h(vue.GlassDialogIcon, () => h('i')),
            h(vue.GlassDialogTitle, () => 'Rename Board'),
            h(vue.GlassDialogDescription, () => 'Everyone will see it.'),
            h(vue.GlassDialogFooter, { stack: true }, () => [
              h(vue.GlassDialogClose, { value: 'cancel' }, () => 'Cancel'),
              h(vue.GlassDialogClose, { variant: 'solid', type: 'submit', class: 'y' }, () => 'Save'),
            ]),
          ]),
        ]),
    )
  }
  alike(
    'asChild',
    () =>
      r(
        react.GlassDialog,
        {},
        r(
          react.GlassDialogTrigger,
          { asChild: true },
          createElement('button', { id: 'own', type: 'button' }, 'Rename'),
        ),
        r(react.GlassDialogContent, { tier }, 'Pane'),
      ),
    () =>
      h(vue.GlassDialog, () => [
        h(vue.GlassDialogTrigger, { asChild: true }, () => h('button', { id: 'own', type: 'button' }, 'Rename')),
        h(vue.GlassDialogContent, { tier }, () => 'Pane'),
      ]),
  )
})

describe('GlassSearch next to the React one', () => {
  const layers = [
    {
      value: 'apps',
      label: 'Apps',
      items: [
        { value: 'notes', label: 'Notes' },
        { value: 'mail', label: 'Mail' },
      ],
    },
    {
      value: 'files',
      label: 'Files',
      items: [
        { value: 'n', label: 'notes.txt', description: 'Yesterday' },
        { value: 'x', label: 'no.pdf', disabled: true },
      ],
    },
  ]
  const pictured: react.GlassSearchLayer[] = layers.map((layer) => ({
    ...layer,
    icon: createElement('i', { 'data-icon': layer.value }),
    items: layer.items.map((item) => ({ ...item, icon: createElement('b', { 'data-icon': item.value }) })),
  }))
  const cases = [
    {},
    { placeholder: 'Search', name: 'q', id: 's', 'aria-describedby': 'd' },
    { defaultQuery: 'no', tempo: 'quick' },
    { query: 'nothing like it', empty: 'Nothing' },
    { defaultLayer: 'files', material: 'tinted' },
    { disabled: true, arrive: true, layer: 'apps', placeholder: 'Search' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => r(react.GlassSearch, { ...props, layers: pictured, label: 'Find', tier, className: 'x' }),
      () =>
        h(
          vue.GlassSearch,
          { ...props, layers, label: 'Find', tier, class: 'x' },
          {
            icon: ({ layer, item }: { layer: vue.GlassSearchLayer; item?: vue.GlassSearchItem | undefined }) =>
              item === undefined ? h('i', { 'data-icon': layer.value }) : h('b', { 'data-icon': item.value }),
          },
        ),
    )
})

describe('GlassToaster next to the React one', () => {
  alike(
    'renders nothing in place',
    () => r(react.GlassToaster, {}),
    () => h(vue.GlassToaster),
  )
})

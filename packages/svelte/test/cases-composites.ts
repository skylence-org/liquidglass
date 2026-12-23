import { createElement, type ReactNode } from 'react'
import { createRawSnippet } from 'svelte'

import * as react from '../../react/src/index.ts'
import * as svelte from '../src/index.ts'
import Accordion from './fixtures/Accordion.svelte'
import ButtonGroup from './fixtures/ButtonGroup.svelte'
import ButtonGroups from './fixtures/ButtonGroups.svelte'
import Dialog from './fixtures/Dialog.svelte'
import { html, ignore, list, page, tier, type Case } from './same.ts'

const { cases, same } = list()

const WORDS = ['One', 'Two', 'Three']
const reactItems = (off?: string, plain = false): ReactNode =>
  WORDS.map((word) =>
    createElement(
      react.GlassAccordionItem,
      { key: word, value: plain ? undefined : word.toLowerCase(), disabled: word === off },
      createElement(react.GlassAccordionTrigger, null, word),
      createElement(
        react.GlassAccordionContent,
        null,
        createElement('p', null, `${word} content, wider than its label, on a few lines of its own.`),
      ),
    ),
  )
for (const props of [
  {},
  { multiple: true, defaultValue: ['one', 'three'], tint: 0.4, blur: 6 },
  { value: ['two'], tempo: 'quick', collapsible: false, id: 'a' },
] as const) {
  const { value, defaultValue, ...rest } = { value: undefined, defaultValue: undefined, ...props }
  const kept = {
    ...rest,
    ...(value === undefined ? {} : { value: [...value] }),
    ...(defaultValue === undefined ? {} : { defaultValue: [...defaultValue] }),
    tier,
  } as const
  same(
    'GlassAccordion, pills',
    props,
    () =>
      createElement(
        react.GlassAccordion,
        { ...kept, className: 'x', style: { marginLeft: 3 } },
        createElement(react.GlassAccordionPrevious, { className: 'up', style: { top: 3 } }),
        createElement(react.GlassAccordionNext, { 'aria-label': 'Down' }),
        createElement(react.GlassAccordionList, null, reactItems('Three')),
        createElement(react.GlassAccordionClose),
      ),
    () =>
      page(Accordion, {
        ...kept,
        class: 'x',
        style: 'margin-left: 3px',
        off: 'Three',
        previous: { class: 'up', style: 'top: 3px' },
        next: { 'aria-label': 'Down' },
      }),
  )
}
same(
  'GlassAccordion, tiles',
  {},
  () => createElement(react.GlassAccordion, { tier, variant: 'tiles', defaultValue: ['one'] }, reactItems()),
  () => page(Accordion, { tier, variant: 'tiles', defaultValue: ['one'] }),
)
same(
  'GlassAccordion, items without a value',
  {},
  () => createElement(react.GlassAccordion, { tier, variant: 'tiles' }, reactItems(undefined, true)),
  () => page(Accordion, { tier, variant: 'tiles', plain: true }),
)

for (const props of [
  { label: 'Deploy' },
  { label: 'Deploy', size: 'sm', material: 'tinted', id: 'd', type: 'submit' },
  { label: 'Deploy', size: 'lg', disabled: true, pendingLabel: 'Deploying' },
] as const) {
  const { label, ...rest } = props
  same(
    'GlassActionButton',
    props,
    () => createElement(react.GlassActionButton, { ...rest, tier, className: 'x', onAction: ignore, children: label }),
    () => page(svelte.GlassActionButton, { ...props, tier, class: 'x', onAction: ignore }),
  )
}
same(
  'GlassActionButton with an icon',
  {},
  () =>
    createElement(react.GlassActionButton, {
      tier,
      onAction: ignore,
      icon: createElement('b', null, '+'),
      children: 'Add',
    }),
  () => page(svelte.GlassActionButton, { tier, onAction: ignore, label: 'Add', icon: html('<b>+</b>') }),
)

const reactGroup = (props: react.GlassButtonGroupProps, item: Partial<react.GlassButtonGroupItemProps>): ReactNode =>
  createElement(
    react.GlassButtonGroup,
    props,
    createElement(react.GlassButtonGroupItem, { value: 'a', ...item }, 'A'),
    createElement(react.GlassButtonGroupItem, { value: 'b', ...item }, 'B'),
    createElement(react.GlassButtonGroupSeparator),
    createElement(react.GlassButtonGroupText, null, '3'),
    createElement(react.GlassButtonGroupItem, { value: 'c', ...item }, 'C'),
  )
for (const props of [
  {},
  { size: 'sm', orientation: 'vertical', tempo: 'quick', material: 'clear', id: 'g', 'aria-label': 'Align' },
  { size: 'lg', selection: 'single', defaultValue: ['b'] },
  { selection: 'multiple', value: ['a', 'c'], disabled: true },
] as const) {
  const item = 'size' in props && props.size === 'sm' ? { reveal: 'Word', 'aria-label': 'Named' } : {}
  same(
    'GlassButtonGroup',
    props,
    () => reactGroup({ ...props, tier, className: 'x', style: { marginLeft: 3 } }, item),
    () => page(ButtonGroup, { ...props, tier, class: 'x', style: 'margin-left: 3px', item }),
  )
}
same(
  'GlassButtonGroup of groups',
  { frame: true },
  () =>
    createElement(
      react.GlassButtonGroup,
      { tier },
      createElement(react.GlassButtonGroup, { tier }, createElement(react.GlassButtonGroupItem, { value: 'a' }, 'A')),
      createElement(
        react.GlassButtonGroup,
        { tier, orientation: 'vertical' },
        createElement(react.GlassButtonGroupItem, { value: 'b' }, 'B'),
      ),
    ),
  // (The server writes the outer group before it meets the ones inside.)
  () => page(ButtonGroups, { tier, frame: true }),
)

for (const props of [
  {},
  { defaultOpen: true },
  { alert: true },
  { modal: 'trap-focus', inline: true, stack: true },
  { modal: false },
] as const) {
  const { inline, stack, ...rest } = { inline: false, stack: undefined, ...props }
  const own = 'alert' in props
  same(
    'GlassDialog',
    props,
    () =>
      createElement(
        react.GlassDialog,
        rest,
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
    () => page(Dialog, { ...rest, stack, own, content: { tier, inline, class: 'x', style: 'margin-left: 3px' } }),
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
        layers: layers.map((layer) => ({ ...layer, icon: createElement('i', null, layer.value) })),
        label: 'Search',
        tier,
        className: 'x',
        style: { marginLeft: 3 },
      }),
    () =>
      page(svelte.GlassSearch, {
        ...props,
        layers,
        label: 'Search',
        tier,
        class: 'x',
        style: 'margin-left: 3px',
        icon: createRawSnippet((layer: () => { value: string }) => ({ render: () => `<i>${layer().value}</i>` })),
      }),
  )

same(
  'GlassToaster, nothing in place',
  {},
  () => createElement(react.GlassToaster),
  () => page(svelte.GlassToaster, {}),
)

export const COMPOSITES: readonly Case[] = cases

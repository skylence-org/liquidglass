import * as react from '@skylence-ai/liquidglass-react'
import { createElement, type ReactNode } from 'react'
import { For, type JSX } from 'solid-js'

import * as solid from '../src/index.ts'
import { ignore, list, tier } from './same.ts'

const { cases, same } = list()
export { cases }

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
const Items = (props: { off?: string; plain?: boolean }): JSX.Element => (
  <For each={WORDS}>
    {(word) => (
      <solid.GlassAccordionItem
        value={props.plain === true ? undefined : word.toLowerCase()}
        disabled={word === props.off}
      >
        <solid.GlassAccordionTrigger>{word}</solid.GlassAccordionTrigger>
        <solid.GlassAccordionContent>
          <p>{`${word} content, wider than its label, on a few lines of its own.`}</p>
        </solid.GlassAccordionContent>
      </solid.GlassAccordionItem>
    )}
  </For>
)
const pills: Pick<
  solid.GlassAccordionProps & react.GlassAccordionProps,
  'multiple' | 'defaultValue' | 'tint' | 'blur' | 'value' | 'tempo' | 'collapsible' | 'id'
>[] = [
  {},
  { multiple: true, defaultValue: ['one', 'three'], tint: 0.4, blur: 6 },
  { value: ['two'], tempo: 'quick', collapsible: false, id: 'a' },
]
for (const props of pills)
  same(
    'GlassAccordion, pills',
    props,
    () =>
      createElement(
        react.GlassAccordion,
        { ...props, tier, className: 'x', style: { marginLeft: 3 } },
        createElement(react.GlassAccordionPrevious, { className: 'up', style: { top: 3 } }),
        createElement(react.GlassAccordionNext, { 'aria-label': 'Down' }),
        createElement(react.GlassAccordionList, null, reactItems('Three')),
        createElement(react.GlassAccordionClose),
      ),
    () => (
      <solid.GlassAccordion {...props} tier={tier} class="x" style={{ 'margin-left': '3px' }}>
        <solid.GlassAccordionPrevious class="up" style={{ top: '3px' }} />
        <solid.GlassAccordionNext aria-label="Down" />
        <solid.GlassAccordionList>
          <Items off="Three" />
        </solid.GlassAccordionList>
        <solid.GlassAccordionClose />
      </solid.GlassAccordion>
    ),
  )
same(
  'GlassAccordion, tiles',
  { style: 'a string' },
  () =>
    createElement(
      react.GlassAccordion,
      { tier, variant: 'tiles', defaultValue: ['one'], tint: 0.4, style: { marginLeft: 3 } },
      reactItems(),
    ),
  () => (
    <solid.GlassAccordion tier={tier} variant="tiles" defaultValue={['one']} tint={0.4} style="margin-left:3px">
      <Items />
    </solid.GlassAccordion>
  ),
)
same(
  'GlassAccordion, items without a value, and a control with content',
  {},
  () =>
    createElement(
      react.GlassAccordion,
      { tier, variant: 'tiles' },
      reactItems(undefined, true),
      createElement(react.GlassAccordionClose, null, createElement('b', null, 'Shut')),
    ),
  () => (
    <solid.GlassAccordion tier={tier} variant="tiles">
      <Items plain />
      <solid.GlassAccordionClose>
        <b>Shut</b>
      </solid.GlassAccordionClose>
    </solid.GlassAccordion>
  ),
)

for (const { label, ...props } of [
  { label: 'Deploy' },
  { label: 'Deploy', size: 'sm', material: 'tinted', id: 'd', type: 'submit' },
  { label: 'Deploy', size: 'lg', disabled: true, pendingLabel: 'Deploying' },
] as const)
  same(
    'GlassActionButton',
    props,
    () => createElement(react.GlassActionButton, { ...props, tier, className: 'x', onAction: ignore, children: label }),
    () => (
      <solid.GlassActionButton {...props} tier={tier} class="x" onAction={ignore}>
        {label}
      </solid.GlassActionButton>
    ),
  )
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
  () => (
    <solid.GlassActionButton tier={tier} onAction={ignore} icon={<b>+</b>}>
      Add
    </solid.GlassActionButton>
  ),
)

for (const { reveal, ...props } of [
  {},
  {
    reveal: 'Word',
    size: 'sm',
    orientation: 'vertical',
    tempo: 'quick',
    material: 'clear',
    id: 'g',
    'aria-label': 'Align',
  },
  { size: 'lg', selection: 'single', defaultValue: ['b'] },
  { selection: 'multiple', value: ['a', 'c'], disabled: true },
] as (react.GlassButtonGroupProps & solid.GlassButtonGroupProps & { reveal?: string })[]) {
  const item = reveal === undefined ? {} : { reveal, 'aria-label': 'Named' }
  same(
    'GlassButtonGroup',
    props,
    () =>
      createElement(
        react.GlassButtonGroup,
        { ...props, tier, className: 'x', style: { marginLeft: 3 } } as react.GlassButtonGroupProps,
        createElement(react.GlassButtonGroupItem, { value: 'a', ...item }, 'A'),
        createElement(react.GlassButtonGroupItem, { value: 'b', ...item }, 'B'),
        createElement(react.GlassButtonGroupSeparator),
        createElement(react.GlassButtonGroupText, null, '3'),
        createElement(react.GlassButtonGroupItem, { value: 'c', ...item }, 'C'),
      ),
    () => (
      <solid.GlassButtonGroup {...props} tier={tier} class="x" style={{ 'margin-left': '3px' }}>
        <solid.GlassButtonGroupItem value="a" {...item}>
          A
        </solid.GlassButtonGroupItem>
        <solid.GlassButtonGroupItem value="b" {...item}>
          B
        </solid.GlassButtonGroupItem>
        <solid.GlassButtonGroupSeparator />
        <solid.GlassButtonGroupText>3</solid.GlassButtonGroupText>
        <solid.GlassButtonGroupItem value="c" {...item}>
          C
        </solid.GlassButtonGroupItem>
      </solid.GlassButtonGroup>
    ),
  )
}
same(
  'GlassButtonGroup of groups',
  {},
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
  () => (
    <solid.GlassButtonGroup tier={tier}>
      <solid.GlassButtonGroup tier={tier}>
        <solid.GlassButtonGroupItem value="a">A</solid.GlassButtonGroupItem>
      </solid.GlassButtonGroup>
      <solid.GlassButtonGroup tier={tier} orientation="vertical">
        <solid.GlassButtonGroupItem value="b">B</solid.GlassButtonGroupItem>
      </solid.GlassButtonGroup>
    </solid.GlassButtonGroup>
  ),
)

import * as angular from '@skylence-ai/liquidglass-angular'
import * as react from '@skylence-ai/liquidglass-react'
import { createElement, type ReactNode } from 'react'
import { beforeAll } from 'vite-plus/test'

import { alike, bind, list } from './alike.ts'
import { loadGlassCss } from './helpers.ts'

beforeAll(loadGlassCss)

const { cases, same } = list()
const ignore = (): void => {}
const tier = 'css'

const WORDS = ['One', 'Two', 'Three']
const said = (word: string): string => `${word} content, wider than its label, on a few lines of its own.`
const reactItems = (off?: string, plain = false): ReactNode =>
  WORDS.map((word) =>
    createElement(
      react.GlassAccordionItem,
      { key: word, value: plain ? undefined : word.toLowerCase(), disabled: word === off },
      createElement(react.GlassAccordionTrigger, null, word),
      createElement(react.GlassAccordionContent, null, createElement('p', null, said(word))),
    ),
  )
const items = (off?: string, plain = false): string =>
  WORDS.map(
    (
      word,
    ) => `<div lgGlassAccordionItem ${plain ? '' : `value="${word.toLowerCase()}"`} ${word === off ? 'disabled' : ''}>
      <h3 lgGlassAccordionTrigger>${word}</h3>
      <div lgGlassAccordionContent><p>${said(word)}</p></div>
    </div>`,
  ).join('')

const pills: Pick<
  react.GlassAccordionProps,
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
    `<div lgGlassAccordion ${bind(props)} tier="css" class="x" style="margin-left: 3px">
      <span lgGlassAccordionPrevious class="up" style="top: 3px"></span>
      <span lgGlassAccordionNext aria-label="Down"></span>
      <div lgGlassAccordionList>${items('Three')}</div>
      <span lgGlassAccordionClose></span>
    </div>`,
  )
same(
  'GlassAccordion, tiles, inputs written plainly',
  {},
  () => createElement(react.GlassAccordion, { tier, variant: 'tiles', defaultValue: ['one'], tint: 0.4 }, reactItems()),
  `<div lgGlassAccordion tier="css" variant="tiles" [defaultValue]="['one']" tint="0.4">${items()}</div>`,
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
  `<div lgGlassAccordion tier="css" variant="tiles">
    ${items(undefined, true)}<span lgGlassAccordionClose><b>Shut</b></span>
  </div>`,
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
    `<button lgGlassActionButton ${bind(props)} tier="css" class="x" [action]="ignore"></button>`,
    { ignore },
  )
}
same(
  'GlassActionButton with an icon, inputs written plainly',
  {},
  () =>
    createElement(react.GlassActionButton, {
      tier,
      size: 'sm',
      material: 'tinted',
      onAction: ignore,
      icon: createElement('b', null, '+'),
      children: 'Add',
    }),
  `<button lgGlassActionButton tier="css" size="sm" material="tinted" label="Add" [action]="ignore"><b lgIcon>+</b></button>`,
  { ignore },
)

const groups: { group: react.GlassButtonGroupProps; reveal?: string }[] = [
  { group: {} },
  {
    group: { size: 'sm', orientation: 'vertical', tempo: 'quick', material: 'clear', id: 'g' },
    reveal: 'Word',
  },
  { group: { size: 'lg', selection: 'single', defaultValue: ['b'] } },
  { group: { selection: 'multiple', value: ['a', 'c'], disabled: true } },
]
for (const { group, reveal } of groups) {
  const item = reveal === undefined ? {} : { reveal, 'aria-label': 'Named' }
  const named = reveal === undefined ? '' : `reveal="${reveal}" aria-label="Named"`
  same(
    'GlassButtonGroup',
    group,
    () =>
      createElement(
        react.GlassButtonGroup,
        { ...group, tier, 'aria-label': 'Align', className: 'x', style: { marginLeft: 3 } },
        createElement(react.GlassButtonGroupItem, { value: 'a', ...item }, 'A'),
        createElement(react.GlassButtonGroupItem, { value: 'b', ...item }, 'B'),
        createElement(react.GlassButtonGroupSeparator),
        createElement(react.GlassButtonGroupText, null, '3'),
        createElement(react.GlassButtonGroupItem, { value: 'c', ...item }, 'C'),
      ),
    `<div lgGlassButtonGroup ${bind(group)} tier="css" aria-label="Align" class="x" style="margin-left: 3px">
      <button lgGlassButtonGroupItem value="a" ${named}>A</button>
      <button lgGlassButtonGroupItem value="b" ${named}>B</button>
      <span lgGlassButtonGroupSeparator></span>
      <span lgGlassButtonGroupText>3</span>
      <button lgGlassButtonGroupItem value="c" ${named}>C</button>
    </div>`,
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
  `<div lgGlassButtonGroup tier="css">
    <div lgGlassButtonGroup tier="css"><button lgGlassButtonGroupItem value="a">A</button></div>
    <div lgGlassButtonGroup tier="css" orientation="vertical"><button lgGlassButtonGroupItem value="b">B</button></div>
  </div>`,
)

alike(cases, [
  angular.GlassAccordion,
  angular.GlassAccordionClose,
  angular.GlassAccordionContent,
  angular.GlassAccordionItem,
  angular.GlassAccordionList,
  angular.GlassAccordionNext,
  angular.GlassAccordionPrevious,
  angular.GlassAccordionTrigger,
  angular.GlassActionButton,
  angular.GlassButtonGroup,
  angular.GlassButtonGroupItem,
  angular.GlassButtonGroupSeparator,
  angular.GlassButtonGroupText,
])

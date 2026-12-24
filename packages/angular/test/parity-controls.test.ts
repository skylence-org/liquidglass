import * as angular from '@skylence-ai/liquidglass-angular'
import * as react from '@skylence-ai/liquidglass-react'
import { createElement, Fragment } from 'react'
import { beforeAll } from 'vite-plus/test'

import { alike, bind, list } from './alike.ts'
import { loadGlassCss } from './helpers.ts'

beforeAll(loadGlassCss)

const { cases, same } = list()
const ignore = (): void => {}
const tier = 'css'

for (const props of [
  {},
  { size: 'sm', color: '#ff0000', name: 'wifi', value: 'yes', id: 's', 'aria-label': 'Wi-Fi' },
  { size: 'lg', disabled: true, required: true },
] as const)
  same(
    'GlassSwitch',
    props,
    () => createElement(react.GlassSwitch, { ...props, tier, className: 'x', style: { marginLeft: 3 } }),
    `<span lgGlassSwitch ${bind(props)} [tier]="'css'" class="x" style="margin-left: 3px"></span>`,
  )
for (const props of [{ defaultChecked: true }, { defaultChecked: false }, { checked: true }, { checked: false }])
  same(
    'GlassSwitch',
    props,
    () => createElement(react.GlassSwitch, { ...props, tier, onCheckedChange: ignore }),
    `<span lgGlassSwitch ${bind(props)} [tier]="'css'"></span>`,
  )
same(
  'GlassSwitch, attributes written plainly and by name',
  {},
  () =>
    createElement(react.GlassSwitch, {
      tier,
      size: 'sm',
      color: 'red',
      id: 's',
      name: 'wifi',
      value: 'yes',
      title: 'Wi-Fi',
      'aria-label': 'Wi-Fi',
      'aria-describedby': 'note',
      'aria-invalid': true,
      tabIndex: -1,
      disabled: true,
      defaultChecked: true,
      form: 'settings',
    }),
  `<span lgGlassSwitch tier="css" size="sm" color="red" id="s" name="wifi" value="yes" title="Wi-Fi" aria-label="Wi-Fi"
    aria-describedby="note" aria-invalid="true" tabindex="-1" disabled [defaultChecked]="true"
    [inputAttributes]="{ form: 'settings' }"></span>`,
)

for (const props of [
  {},
  { size: 'sm', shape: 'circle', color: '#ff0000', name: 'remember', value: 'yes', id: 'c' },
  { size: 'lg', disabled: true },
  { defaultChecked: true },
  { checked: true },
  { checked: false },
] as const)
  same(
    'GlassCheckbox',
    props,
    () => createElement(react.GlassCheckbox, { ...props, tier, className: 'x', onCheckedChange: ignore }),
    `<span lgGlassCheckbox ${bind(props)} [tier]="'css'" class="x"></span>`,
  )

for (const props of [
  {},
  { size: 'sm', defaultValue: 30, label: 'Volume', showValue: true, name: 'volume' },
  { size: 'xl', value: 150, min: 100, max: 200, step: 5, color: '#ff0000', id: 'v', label: 'Volume' },
  { value: 0.3, min: 0, max: 1, step: 0.1, showValue: true, disabled: true },
] as const)
  same(
    'GlassSlider',
    props,
    () =>
      createElement(react.GlassSlider, {
        ...props,
        tier,
        className: 'x',
        style: { marginLeft: 3 },
        onValueChange: ignore,
      }),
    `<div lgGlassSlider ${bind(props)} [tier]="'css'" class="x" style="margin-left: 3px"></div>`,
  )
same(
  'GlassSlider',
  { label: 'an element' },
  () => createElement(react.GlassSlider, { tier, label: createElement('b', null, 'Contrast') }),
  `<ng-template #label><b>Contrast</b></ng-template><div lgGlassSlider [tier]="'css'" [label]="label"></div>`,
)

for (const props of [
  {},
  { size: 'sm', type: 'email', name: 'email', required: true, placeholder: 'Email', id: 'e' },
  { size: 'lg', defaultValue: 'abc', clearLabel: 'Effacer' },
  { defaultValue: 'abc', disabled: true },
  { value: 'abc' },
  { value: '' },
  { type: 'number', value: 12 },
  { value: 'abc', clearable: false, 'aria-invalid': true },
] as const)
  same(
    'GlassInput',
    props,
    () => createElement(react.GlassInput, { ...props, tier, className: 'x', inputClassName: 'y', onChange: ignore }),
    `<div lgGlassInput ${bind(props)} [tier]="'css'" class="x" [inputClass]="'y'"></div>`,
  )
same(
  'GlassInput, with what stands beside the text and GlassInputError',
  {},
  () =>
    createElement(
      'div',
      null,
      createElement(react.GlassInput, {
        tier,
        type: 'email',
        placeholder: 'you',
        autoComplete: 'email',
        inputMode: 'email',
        readOnly: true,
        start: createElement('i', null, '@'),
        end: '.com',
      }),
      createElement(react.GlassInputError, { match: 'valueMissing', className: 'z', children: 'Enter your email.' }),
    ),
  '<ng-template #at><i>&#64;</i></ng-template><div>' +
    '<div lgGlassInput tier="css" type="email" placeholder="you" autocomplete="email" inputmode="email" readonly [start]="at" end=".com"></div>' +
    '<div lgGlassInputError match="valueMissing" class="z">Enter your email.</div></div>',
)

const options = [
  { value: 'day', label: 'Day' },
  { value: 'a week', label: 'Week', disabled: true },
  { value: 'month', label: 'Month', 'aria-label': 'This month' },
]
for (const props of [
  {},
  { size: 'sm', orientation: 'vertical', name: 'range', defaultValue: 'month', id: 't' },
  { size: 'lg', value: 'month', activation: 'manual' },
  { value: null },
  { defaultValue: null },
] as const)
  same(
    'GlassTabs',
    props,
    () => createElement(react.GlassTabs, { ...props, options, tier, className: 'x', 'aria-label': 'Range' }),
    `<div lgGlassTabs [options]="options" ${bind(props)} [tier]="'css'" class="x" aria-label="Range"></div>`,
    { options },
  )
same(
  'GlassTabs',
  { icons: true, panels: true },
  () => {
    const props: react.GlassTabsProps = {
      tier,
      options: [
        { value: 'day', label: 'Day', icon: createElement('svg', { 'data-icon': 'day' }) },
        { value: 'month', label: createElement('b', null, 'Month') },
      ],
      children: createElement(
        Fragment,
        null,
        createElement(react.GlassTabPanel, { value: 'day', className: 'x' }, 'Days'),
        createElement(react.GlassTabPanel, { value: 'month', tabIndex: -1 }, 'Months'),
      ),
    }
    return createElement(react.GlassTabs, props)
  },
  '<ng-template #sun><svg data-icon="day"></svg></ng-template><ng-template #month><b>Month</b></ng-template>' +
    `<div lgGlassTabs #range tier="css" [options]="[{ value: 'day', label: 'Day', icon: sun }, { value: 'month', label: month }]"></div>` +
    '<div lgGlassTabPanel [tabs]="range" value="day" class="x">Days</div>' +
    '<div lgGlassTabPanel [tabs]="range" value="month" tabindex="-1">Months</div>',
)

for (const props of [
  {},
  { name: 'section', defaultValue: 'me', id: 't' },
  { value: 'me', activation: 'manual', tint: 0.4 },
  { value: null },
] as const)
  same(
    'GlassTabBar',
    props,
    () => {
      const items: react.GlassTabBarItem[] = [
        { value: 'home', label: 'Home', icon: createElement('svg', { 'data-icon': 'home' }) },
        { value: 'my mail', label: 'Mail', icon: createElement('svg', { 'data-icon': 'home' }), disabled: true },
        { value: 'me', label: createElement('b', null, 'Me'), icon: createElement('svg', { 'data-icon': 'home' }) },
      ]
      return createElement(
        react.GlassTabBar,
        { ...props, items, tier, className: 'x', 'aria-label': 'Sections' },
        createElement(react.GlassTabBarPanel, { value: 'home', className: 'x' }, 'Homes'),
        createElement(react.GlassTabBarPanel, { value: 'me', tabIndex: -1 }, 'Mine'),
      )
    },
    '<ng-template #sun><svg data-icon="home"></svg></ng-template><ng-template #me><b>Me</b></ng-template>' +
      '<div lgGlassTabBarPanel [bar]="bar" value="home" class="x">Homes</div>' +
      '<div lgGlassTabBarPanel [bar]="bar" value="me" tabindex="-1">Mine</div>' +
      `<div lgGlassTabBar #bar ${bind(props)} tier="css" class="x" aria-label="Sections" [items]="[{ value: 'home', label: 'Home', icon: sun }, { value: 'my mail', label: 'Mail', icon: sun, disabled: true }, { value: 'me', label: me, icon: sun }]"></div>`,
  )

for (const props of [
  { value: 1234.5, locales: 'en-US', format: { minimumFractionDigits: 2 } },
  { value: 7, locales: 'de-DE', follow: true, id: 'c' },
] as const)
  same(
    'GlassCounter',
    props,
    () => createElement(react.GlassCounter, { ...props, className: 'x' }),
    `<span lgGlassCounter ${bind(props)} class="x"></span>`,
  )

for (const props of [
  {},
  { label: 'New', color: '#ff0000', id: 'b' },
  { count: 120, announce: true, 'aria-label': '120 unread' },
  { count: 12, max: 9, 'aria-label': 'Unread' },
  { count: 0, hideZero: true },
  { variant: 'dot', 'aria-label': 'Online' },
] as const)
  same(
    'GlassBadge',
    props,
    () => createElement(react.GlassBadge, { ...props, tier, className: 'x', style: { marginLeft: 3 } }),
    `<span lgGlassBadge ${bind(props)} [tier]="'css'" class="x" style="margin-left: 3px"></span>`,
  )
same(
  'GlassBadge, attributes written plainly',
  {},
  () => createElement(react.GlassBadge, { tier, 'aria-label': '12 unread', count: 12, max: 9 }),
  '<span lgGlassBadge tier="css" aria-label="12 unread" count="12" max="9"></span>',
)

alike(cases, [
  angular.GlassBadge,
  angular.GlassCheckbox,
  angular.GlassCounter,
  angular.GlassInput,
  angular.GlassInputError,
  angular.GlassSlider,
  angular.GlassSwitch,
  angular.GlassTabBar,
  angular.GlassTabBarPanel,
  angular.GlassTabPanel,
  angular.GlassTabs,
])

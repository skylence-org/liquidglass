import * as react from '@skylence-ai/liquidglass-react'
import { createElement, Fragment } from 'react'
import { h } from 'vue'
import { beforeAll, describe } from 'vite-plus/test'

import * as vue from '../src/index.ts'
import { alike } from './alike.ts'
import { styled } from './support.ts'

const ignore = (): void => {}
const tier = 'css'

beforeAll(async () => {
  await styled()
})

describe('GlassSwitch next to the React one', () => {
  const cases = [
    {},
    { size: 'sm', color: '#ff0000', name: 'wifi', value: 'yes', id: 's', 'aria-label': 'Wi-Fi' },
    { size: 'lg', disabled: true, required: true },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassSwitch, { ...props, tier, className: 'x', style: { marginLeft: 3 } }),
      () => h(vue.GlassSwitch, { ...props, tier, class: 'x', style: { marginLeft: '3px' } }),
    )
  for (const props of [{ defaultChecked: true }, { defaultChecked: false }, { checked: true }, { checked: false }])
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassSwitch, { ...props, tier, onCheckedChange: ignore }),
      () => h(vue.GlassSwitch, { ...props, tier }),
    )
})

describe('GlassCheckbox next to the React one', () => {
  const cases = [
    {},
    { size: 'sm', shape: 'circle', color: '#ff0000', name: 'remember', value: 'yes', id: 'c' },
    { size: 'lg', disabled: true },
    { defaultChecked: true },
    { checked: true },
    { checked: false },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassCheckbox, { ...props, tier, className: 'x', onCheckedChange: ignore }),
      () => h(vue.GlassCheckbox, { ...props, tier, class: 'x' }),
    )
})

describe('GlassSlider next to the React one', () => {
  const cases = [
    {},
    { size: 'sm', defaultValue: 30, label: 'Volume', showValue: true, name: 'volume' },
    { size: 'xl', value: 150, min: 100, max: 200, step: 5, color: '#ff0000', id: 'v', label: 'Volume' },
    { value: 0.3, min: 0, max: 1, step: 0.1, showValue: true, disabled: true },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () =>
        createElement(react.GlassSlider, {
          ...props,
          tier,
          className: 'x',
          style: { marginLeft: 3 },
          onValueChange: ignore,
        }),
      () => h(vue.GlassSlider, { ...props, tier, class: 'x', style: { marginLeft: '3px' } }),
    )
})

describe('GlassInput next to the React one', () => {
  const cases = [
    {},
    { size: 'sm', type: 'email', name: 'email', required: true, placeholder: 'Email', id: 'e' },
    { size: 'lg', defaultValue: 'abc', clearLabel: 'Effacer' },
    { defaultValue: 'abc', disabled: true },
    { value: 'abc' },
    { value: '' },
    { type: 'number', value: 12 },
    { value: 'abc', clearable: false, 'aria-invalid': true },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassInput, { ...props, tier, className: 'x', inputClassName: 'y', onChange: ignore }),
      () => h(vue.GlassInput, { ...props, tier, class: 'x', inputClass: 'y' }),
    )
  alike(
    'with a start and an end, and its error after it',
    () =>
      createElement(
        'div',
        null,
        createElement(react.GlassInput, { tier, start: createElement('i', null, '@'), end: '.com' }),
        createElement(react.GlassInputError, { match: 'valueMissing', className: 'z', children: 'Enter your email.' }),
      ),
    () =>
      h('div', [
        h(vue.GlassInput, { tier }, { start: () => h('i', '@'), end: () => '.com' }),
        h(vue.GlassInputError, { match: 'valueMissing', class: 'z' }, { default: () => 'Enter your email.' }),
      ]),
  )
})

describe('GlassTabs next to the React one', () => {
  const options = [
    { value: 'day', label: 'Day' },
    { value: 'a week', label: 'Week', disabled: true },
    { value: 'month', label: 'Month', 'aria-label': 'This month' },
  ]
  const withIcons: react.GlassTabOption[] = options.map((o) => ({
    ...o,
    icon: createElement('svg', { 'data-icon': o.value }),
  }))
  const tabs: react.GlassTabsProps = {
    options: withIcons,
    tier,
    children: createElement(
      Fragment,
      null,
      createElement(react.GlassTabPanel, { value: 'day', className: 'x' }, 'Days'),
      createElement(react.GlassTabPanel, { value: 'month', tabIndex: -1 }, 'Months'),
    ),
  }
  const cases = [
    {},
    { size: 'sm', orientation: 'vertical', name: 'range', defaultValue: 'month', id: 't', 'aria-label': 'Range' },
    { size: 'lg', value: 'month', activation: 'manual' },
    { value: null },
    { defaultValue: null },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassTabs, { ...props, options, tier, className: 'x' }),
      () => h(vue.GlassTabs, { ...props, options, tier, class: 'x' }),
    )
  alike(
    'with icons and panels',
    () => createElement(react.GlassTabs, tabs),
    () =>
      h(
        vue.GlassTabs,
        { options, tier },
        {
          icon: ({ option }: { option: vue.GlassTabOption }) => h('svg', { 'data-icon': option.value }),
          default: () => [
            h(vue.GlassTabPanel, { value: 'day', class: 'x' }, { default: () => 'Days' }),
            h(vue.GlassTabPanel, { value: 'month', tabindex: -1 }, { default: () => 'Months' }),
          ],
        },
      ),
  )
})

const icon = ({ item }: { item: vue.GlassTabBarItem }) => h('svg', { 'data-icon': item.value })

describe('GlassTabBar next to the React one', () => {
  const items = [
    { value: 'home', label: 'Home' },
    { value: 'my mail', label: 'Mail', disabled: true },
    { value: 'me', label: 'Me' },
  ]
  const withIcons: react.GlassTabBarItem[] = items.map((o) => ({
    ...o,
    icon: createElement('svg', { 'data-icon': o.value }),
  }))
  const withPanels: react.GlassTabBarProps = {
    items: withIcons,
    tier,
    children: createElement(
      Fragment,
      null,
      createElement(react.GlassTabBarPanel, { value: 'home', className: 'x' }, 'Homes'),
      createElement(react.GlassTabBarPanel, { value: 'me', tabIndex: -1 }, 'Mine'),
    ),
  }
  const cases = [
    {},
    { name: 'section', defaultValue: 'me', id: 't', 'aria-label': 'Sections' },
    { value: 'me', activation: 'manual', tint: 0.4 },
    { value: null },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassTabBar, { ...props, items: withIcons, tier, className: 'x' }),
      () => h(vue.GlassTabBar, { ...props, items, tier, class: 'x' }, { icon }),
    )
  alike(
    'with panels',
    () => createElement(react.GlassTabBar, withPanels),
    () =>
      h(
        vue.GlassTabBar,
        { items, tier },
        {
          icon,
          default: () => [
            h(vue.GlassTabBarPanel, { value: 'home', class: 'x' }, { default: () => 'Homes' }),
            h(vue.GlassTabBarPanel, { value: 'me', tabindex: -1 }, { default: () => 'Mine' }),
          ],
        },
      ),
  )
})

describe('GlassCounter next to the React one', () => {
  const cases = [
    { value: 1234.5, locales: 'en-US', format: { minimumFractionDigits: 2 } },
    { value: 7, locales: 'de-DE', follow: true, id: 'c' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassCounter, { ...props, className: 'x' }),
      () => h(vue.GlassCounter, { ...props, class: 'x' }),
    )
})

describe('GlassBadge next to the React one', () => {
  const cases = [
    {},
    { label: 'New', color: '#ff0000', id: 'b' },
    { count: 120, announce: true, 'aria-label': '120 unread' },
    { count: 12, max: 9, 'aria-label': 'Unread' },
    { count: 0, hideZero: true },
    { variant: 'dot', 'aria-label': 'Online' },
  ] as const
  for (const props of cases)
    alike(
      JSON.stringify(props),
      () => createElement(react.GlassBadge, { ...props, tier, className: 'x', style: { marginLeft: 3 } }),
      () => h(vue.GlassBadge, { ...props, tier, class: 'x', style: { marginLeft: '3px' } }),
    )
  alike(
    'its label as its content',
    () => createElement(react.GlassBadge, { tier }, 'New'),
    () => h(vue.GlassBadge, { tier }, { default: () => 'New' }),
  )
})

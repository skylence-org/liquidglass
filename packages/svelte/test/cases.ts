import { createElement, Fragment } from 'react'

import * as react from '../../react/src/index.ts'
import * as svelte from '../src/index.ts'
import { COMPOSITES } from './cases-composites.ts'
import { POPUPS } from './cases-popups.ts'
import Field from './fixtures/Field.svelte'
import TabBar from './fixtures/TabBar.svelte'
import Tabs from './fixtures/Tabs.svelte'
import { html, ignore, list, page, tier, type Case } from './same.ts'

const { cases, same } = list()

for (const props of [
  {},
  { size: 'sm', color: '#ff0000', name: 'wifi', value: 'yes', id: 's', 'aria-label': 'Wi-Fi' },
  { size: 'lg', disabled: true, required: true },
  { defaultChecked: true },
  { defaultChecked: false },
  { checked: true },
  { checked: false },
] as const)
  same(
    'GlassSwitch',
    props,
    () =>
      createElement(react.GlassSwitch, {
        ...props,
        tier,
        className: 'x',
        style: { marginLeft: 3 },
        onCheckedChange: ignore,
      }),
    () => page(svelte.GlassSwitch, { ...props, tier, class: 'x', style: 'margin-left: 3px;' }),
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
    () => page(svelte.GlassCheckbox, { ...props, tier, class: 'x' }),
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
    () => page(svelte.GlassSlider, { ...props, tier, class: 'x', style: 'margin-left: 3px' }),
  )
same(
  'GlassSlider, its label a snippet',
  {},
  () => createElement(react.GlassSlider, { tier, label: createElement('b', null, 'Volume') }),
  () => page(svelte.GlassSlider, { tier, label: html('<b>Volume</b>') }),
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
    () => page(svelte.GlassInput, { ...props, tier, class: 'x', inputClass: 'y' }),
  )
same(
  'GlassInput with a start and an end, and its error after it',
  {},
  () =>
    createElement(
      'form',
      null,
      createElement(react.GlassInput, { tier, start: createElement('i', null, '@'), end: '.com' }),
      createElement(react.GlassInputError, { match: 'valueMissing', className: 'z', children: 'Enter your email.' }),
    ),
  () =>
    page(Field, {
      input: { tier, start: html('<i>@</i>'), end: '.com' },
      error: { match: 'valueMissing', class: 'z' },
    }),
)

const options = [
  { value: 'day', label: 'Day' },
  { value: 'a week', label: 'Week', disabled: true },
  { value: 'month', label: 'Month', 'aria-label': 'This month' },
]
for (const props of [
  {},
  { size: 'sm', orientation: 'vertical', name: 'range', defaultValue: 'month', id: 't', 'aria-label': 'Range' },
  { size: 'lg', value: 'month', activation: 'manual' },
  { value: null },
  { defaultValue: null },
] as const)
  same(
    'GlassTabs',
    props,
    () => createElement(react.GlassTabs, { ...props, options, tier, className: 'x' }),
    () => page(svelte.GlassTabs, { ...props, options, tier, class: 'x' }),
  )
same(
  'GlassTabs with icons and panels',
  {},
  () =>
    createElement(react.GlassTabs, {
      options: options.map((o) => ({ ...o, icon: createElement('svg', { 'data-icon': o.value }) })),
      tier,
      children: createElement(
        Fragment,
        null,
        createElement(react.GlassTabPanel, { value: 'day', className: 'x' }, 'Days'),
        createElement(react.GlassTabPanel, { value: 'month', tabIndex: -1 }, 'Months'),
      ),
    }),
  () => page(Tabs, { options, tier, withIcon: true }),
)

const items = [
  { value: 'home', label: 'Home' },
  { value: 'my mail', label: 'Mail', disabled: true },
  { value: 'me', label: 'Me' },
]
for (const props of [
  {},
  { name: 'section', defaultValue: 'me', id: 'b', 'aria-label': 'Sections' },
  { value: 'me', activation: 'manual', tint: 0.4, withPanels: true },
  { value: null },
] as const) {
  const { withPanels = false, ...given }: { withPanels?: boolean } & Omit<react.GlassTabBarProps, 'items'> = props
  same(
    'GlassTabBar',
    props,
    () =>
      createElement(react.GlassTabBar, {
        ...given,
        items: items.map((o) => ({ ...o, icon: createElement('svg', { 'data-icon': o.value }) })),
        tier,
        className: 'x',
        children: withPanels
          ? createElement(
              Fragment,
              null,
              createElement(react.GlassTabBarPanel, { value: 'home', className: 'x' }, 'Homes'),
              createElement(react.GlassTabBarPanel, { value: 'me', tabIndex: -1 }, 'Mine'),
            )
          : undefined,
      }),
    () => page(TabBar, { ...props, items, tier, class: 'x' }),
  )
}

for (const props of [
  { value: 1234.5, locales: 'en-US', format: { minimumFractionDigits: 2 } },
  { value: 7, locales: 'de-DE', follow: true, id: 'n' },
] as const)
  same(
    'GlassCounter',
    props,
    () => createElement(react.GlassCounter, { ...props, className: 'x' }),
    () => page(svelte.GlassCounter, { ...props, class: 'x' }),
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
    () => page(svelte.GlassBadge, { ...props, tier, class: 'x', style: 'margin-left: 3px' }),
  )

/** Every component next to its React counterpart: on the server (server.ssr.test.ts) and mounted (alike.browser.test.ts). */
export const CASES: readonly Case[] = [...cases, ...COMPOSITES, ...POPUPS]

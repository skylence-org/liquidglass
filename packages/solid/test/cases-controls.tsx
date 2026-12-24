import * as react from '@skylence-ai/liquidglass-react'
import { createElement, Fragment } from 'react'

import * as solid from '../src/index.ts'
import { ignore, list, tier } from './same.ts'

const { cases, same } = list()
export { cases }

for (const props of [
  {},
  { size: 'sm', color: '#ff0000', name: 'wifi', value: 'yes', id: 's', 'aria-label': 'Wi-Fi' },
  { size: 'lg', disabled: true, required: true },
] as const)
  same(
    'GlassSwitch',
    props,
    () => createElement(react.GlassSwitch, { ...props, tier, className: 'x', style: { marginLeft: 3 } }),
    () => <solid.GlassSwitch {...props} tier={tier} class="x" style={{ 'margin-left': '3px' }} />,
  )
for (const props of [{ defaultChecked: true }, { defaultChecked: false }, { checked: true }, { checked: false }]) {
  same(
    'GlassSwitch',
    props,
    () => createElement(react.GlassSwitch, { ...props, tier, onCheckedChange: ignore }),
    () => <solid.GlassSwitch {...props} tier={tier} />,
  )
}
same(
  'GlassSwitch',
  { color: 'red', style: 'a string' },
  () => createElement(react.GlassSwitch, { tier, color: 'red', style: { marginLeft: 3 } }),
  () => <solid.GlassSwitch tier={tier} color="red" style="margin-left:3px;" />,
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
    () => <solid.GlassCheckbox {...props} tier={tier} class="x" />,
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
    () => <solid.GlassSlider {...props} tier={tier} class="x" style={{ 'margin-left': '3px' }} />,
  )
same(
  'GlassSlider',
  { label: 'an element' },
  () => createElement(react.GlassSlider, { tier, label: createElement('b', null, 'Contrast') }),
  () => <solid.GlassSlider tier={tier} label={<b>Contrast</b>} />,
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
    () => <solid.GlassInput {...props} tier={tier} class="x" inputClass="y" />,
  )
same(
  'GlassInput',
  { start: 'an element', end: 'a text', after: 'GlassInputError' },
  () =>
    createElement(
      'div',
      null,
      createElement(react.GlassInput, { tier, start: createElement('i', null, '@'), end: '.com' }),
      createElement(react.GlassInputError, { match: 'valueMissing', className: 'z', children: 'Enter your email.' }),
    ),
  () => (
    <div>
      <solid.GlassInput tier={tier} start={<i>@</i>} end=".com" />
      <solid.GlassInputError match="valueMissing" class="z">
        Enter your email.
      </solid.GlassInputError>
    </div>
  ),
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
    () => <solid.GlassTabs {...props} options={options} tier={tier} class="x" />,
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
  () => (
    <solid.GlassTabs
      tier={tier}
      options={[
        { value: 'day', label: 'Day', icon: <svg data-icon="day" /> },
        { value: 'month', label: <b>Month</b> },
      ]}
    >
      <solid.GlassTabPanel value="day" class="x">
        Days
      </solid.GlassTabPanel>
      <solid.GlassTabPanel value="month" tabindex={-1}>
        Months
      </solid.GlassTabPanel>
    </solid.GlassTabs>
  ),
)

for (const props of [
  {},
  { name: 'section', defaultValue: 'me', id: 't', 'aria-label': 'Sections' },
  { value: 'me', activation: 'manual', tint: 0.4 },
  { value: null },
] as const)
  same(
    'GlassTabBar',
    props,
    () => {
      const items: react.GlassTabBarItem[] = [
        { value: 'home', label: 'Home', icon: createElement('svg', { 'data-icon': 'home' }) },
        { value: 'my mail', label: 'Mail', icon: createElement('svg'), disabled: true },
        { value: 'me', label: createElement('b', null, 'Me'), icon: createElement('svg') },
      ]
      return createElement(
        react.GlassTabBar,
        { ...props, items, tier, className: 'x' },
        createElement(react.GlassTabBarPanel, { value: 'home', className: 'x' }, 'Homes'),
        createElement(react.GlassTabBarPanel, { value: 'me', tabIndex: -1 }, 'Mine'),
      )
    },
    () => (
      <solid.GlassTabBar
        {...props}
        tier={tier}
        class="x"
        items={[
          { value: 'home', label: 'Home', icon: <svg data-icon="home" /> },
          { value: 'my mail', label: 'Mail', icon: <svg />, disabled: true },
          { value: 'me', label: <b>Me</b>, icon: <svg /> },
        ]}
      >
        <solid.GlassTabBarPanel value="home" class="x">
          Homes
        </solid.GlassTabBarPanel>
        <solid.GlassTabBarPanel value="me" tabindex={-1}>
          Mine
        </solid.GlassTabBarPanel>
      </solid.GlassTabBar>
    ),
  )

for (const props of [
  { value: 1234.5, locales: 'en-US', format: { minimumFractionDigits: 2 } },
  { value: 7, locales: 'de-DE', follow: true, id: 'c' },
] as const)
  same(
    'GlassCounter',
    props,
    () => createElement(react.GlassCounter, { ...props, className: 'x' }),
    () => <solid.GlassCounter {...props} class="x" />,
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
    () => <solid.GlassBadge {...props} tier={tier} class="x" style={{ 'margin-left': '3px' }} />,
  )
same(
  'GlassBadge',
  { children: 'New' },
  () => createElement(react.GlassBadge, { tier }, 'New'),
  () => <solid.GlassBadge tier={tier}>New</solid.GlassBadge>,
)

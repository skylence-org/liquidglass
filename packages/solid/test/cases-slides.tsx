import * as react from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'

import * as solid from '../src/index.ts'
import { ignore, list, tier } from './same.ts'

const { cases, same } = list()
export { cases }

const options = [
  { value: 'admin', label: 'Admin' },
  { value: 'viewer', label: 'Viewer', disabled: true },
  { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
  { value: 'owner', label: 'Owner', group: 'Staff' },
  { value: 'editor', label: 'Editor', group: 'Staff' },
]
for (const props of [
  {},
  { placeholder: 'Pick a role', name: 'role', required: true },
  { defaultValue: 'guest', tempo: 'quick' },
  { value: 'admin', disabled: true, sideOffset: 20 },
  { search: 'Search roles', empty: 'No role' },
] as const)
  same(
    'GlassSelect',
    props,
    () =>
      createElement(react.GlassSelect, {
        ...props,
        label: 'Role',
        options,
        tier,
        className: 'x',
        onValueChange: ignore,
      }),
    () => <solid.GlassSelect {...props} label="Role" options={options} tier={tier} class="x" onValueChange={ignore} />,
  )

for (const props of [
  { defaultValue: '2026-12-10T09:00' },
  { defaultValue: '2026-12-10T21:05', hourCycle: 12, minuteStep: 5, name: 'when' },
  { value: '23:45', mode: 'time', disabled: true },
  { defaultValue: '2026-12-10', mode: 'date', locale: 'de-DE', min: '2026-12-05', max: '2027-01-12' },
] as const) {
  const all = { locale: 'en-US', ...props, intro: false, 'aria-label': 'Send at' }
  same(
    'GlassDateReel',
    props,
    () => createElement(react.GlassDateReel, { ...all, className: 'x', style: { marginLeft: 3 } }),
    () => <solid.GlassDateReel {...all} class="x" style={{ 'margin-left': '3px' }} />,
  )
}

for (const props of [
  {},
  { size: 'lg', color: '#ff0000', ink: '#000000', shimmer: false, id: 's' },
  { disabled: true, fill: false, mirror: true, pendingLabel: 'Sending', successLabel: 'Sent' },
] as const)
  same(
    'GlassSlideToConfirm',
    props,
    () =>
      createElement(react.GlassSlideToConfirm, {
        ...props,
        hint: false,
        tier,
        className: 'x',
        style: { marginLeft: 3 },
        onConfirm: ignore,
        children: 'Slide',
      }),
    () => (
      <solid.GlassSlideToConfirm
        {...props}
        hint={false}
        tier={tier}
        class="x"
        style={{ 'margin-left': '3px' }}
        onConfirm={ignore}
      >
        Slide
      </solid.GlassSlideToConfirm>
    ),
  )
same(
  'GlassSlideToConfirm with an icon',
  {},
  () =>
    createElement(react.GlassSlideToConfirm, {
      hint: false,
      tier,
      onConfirm: ignore,
      icon: createElement('b', null, '$'),
      children: 'Slide',
    }),
  () => (
    <solid.GlassSlideToConfirm hint={false} tier={tier} onConfirm={ignore} icon={<b>$</b>}>
      Slide
    </solid.GlassSlideToConfirm>
  ),
)

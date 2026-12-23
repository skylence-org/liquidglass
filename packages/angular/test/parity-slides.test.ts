import * as angular from '@skylence-ai/liquidglass-angular'
import * as react from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'
import { beforeAll } from 'vite-plus/test'

import { alike, bind, list } from './alike.ts'
import { loadGlassCss } from './helpers.ts'

beforeAll(loadGlassCss)

const { cases, same } = list()
const ignore = (): void => {}
const tier = 'css'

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
    `<div lgGlassSelect ${bind(props)} label="Role" [options]="options" tier="css" class="x"></div>`,
    { options },
  )

for (const props of [
  { defaultValue: '2026-12-10T09:00' },
  { defaultValue: '2026-12-10T21:05', hourCycle: 12, minuteStep: 5, name: 'when' },
  { value: '23:45', mode: 'time', disabled: true },
  { defaultValue: '2026-12-10', mode: 'date', locale: 'de-DE', min: '2026-12-05', max: '2027-01-12' },
] as const) {
  const all = { locale: 'en-US', ...props, intro: false }
  same(
    'GlassDateReel',
    all,
    () =>
      createElement(react.GlassDateReel, {
        ...all,
        'aria-label': 'Send at',
        className: 'x',
        style: { marginLeft: 3 },
      }),
    `<div lgGlassDateReel ${bind(all)} aria-label="Send at" class="x" style="margin-left: 3px"></div>`,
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
    `<div lgGlassSlideToConfirm ${bind(props)} label="Slide" hint="false" tier="css" class="x" style="margin-left: 3px" [confirm]="ignore"></div>`,
    { ignore },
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
  `<ng-template #dollar><b>$</b></ng-template>
    <div lgGlassSlideToConfirm label="Slide" hint="false" tier="css" [icon]="dollar" [confirm]="ignore"></div>`,
  { ignore },
)

alike(cases, [angular.GlassDateReel, angular.GlassSelect, angular.GlassSlideToConfirm])

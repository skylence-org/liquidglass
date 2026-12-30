import type { SvelteHTMLElements } from 'svelte/elements'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { leaked } from '../../react/src/test-helpers.ts'
import * as svelte from '../src/index.ts'
import Options from './fixtures/Options.svelte'
import { cleanup, render } from './helpers.ts'
import { html, page, type Case } from './same.ts'

// An option of a component is not an attribute of its element. Each component is rendered here with every option its type
// adds to the element's own props (`Own` makes the type checker ask for a new one), and the attributes are read.

/** (`ref` and `children` are the component's own, and no options.) */
type Own<P, T extends keyof SvelteHTMLElements> = Required<Omit<P, keyof SvelteHTMLElements[T] | 'ref' | 'children'>>

const nothing = (): void => {}
const backdrop = document.createElement('canvas')

const GLASS: Own<svelte.GlassProps, 'div'> = {
  refraction: 20,
  bevel: 40,
  tint: 0.5,
  material: 'clear',
  backdrop,
  live: true,
  interactive: true,
  pull: true,
  tier: 'css',
}
const BUTTON: Own<svelte.GlassButtonProps, 'button'> = {
  ...GLASS,
  size: 'lg',
  icon: html('<i>+</i>'),
  iconPosition: 'start',
  tempo: 'quick',
}
const CONTROL: Own<svelte.GlassAccordionControlProps, 'button'> = { ...GLASS, tempo: 'quick' }
const TRIGGER: Own<svelte.GlassMenuTriggerProps, 'button'> = { ...BUTTON, child: undefined }
const PANE = { tint: 0.5, blur: 3, optics: { saturation: 1 }, backdrop, live: true, tier: 'css' } as const
const PLACED = {
  ...PANE,
  side: 'right',
  align: 'end',
  sideOffset: 4,
  alignOffset: 4,
  closeOnEscape: true,
  closeOnOutsidePress: true,
} as const
const CARD: Own<svelte.GlassCardProps, 'div'> = { ...PANE, material: 'clear' }
const MENU: Own<svelte.GlassMenuContentProps, 'div'> = { ...PLACED, loop: true }
const POPOVER: Own<svelte.GlassPopoverContentProps, 'div'> = { ...PLACED, over: 'center', from: 'top' }
const DIALOG: Own<svelte.GlassDialogContentProps, 'dialog'> = {
  ...PANE,
  dim: 0.4,
  inline: true,
  closeOnEscape: true,
  closeOnOutsidePress: true,
}
const ACCORDION: Own<svelte.GlassAccordionProps, 'div'> = {
  ...PANE,
  variant: 'pills',
  multiple: true,
  collapsible: true,
  value: ['one'],
  defaultValue: [],
  onValueChange: nothing,
  bounce: true,
  tempo: 'quick',
}
const GROUP: Own<svelte.GlassButtonGroupProps, 'div'> = {
  refraction: 20,
  bevel: 40,
  tint: 0.5,
  material: 'clear',
  backdrop,
  live: true,
  interactive: true,
  pull: true,
  tier: 'css',
  orientation: 'vertical',
  size: 'sm',
  disabled: false,
  loop: true,
  selection: 'single',
  value: ['a'],
  defaultValue: [],
  frame: false,
  onValueChange: nothing,
  tempo: 'quick',
}
const GROUP_ITEM: Own<svelte.GlassButtonGroupItemProps, 'button'> = { reveal: 'Bold' }
const ACTION: Own<svelte.GlassActionButtonProps, 'button'> = {
  refraction: 20,
  bevel: 40,
  tint: 0.5,
  material: 'clear',
  backdrop,
  live: true,
  pull: true,
  tier: 'css',
  onAction: nothing,
  onActionError: nothing,
  size: 'md',
  pendingLabel: 'Saving',
  successLabel: 'Saved',
  errorLabel: 'Failed',
  resetAfter: 0,
  resetKey: 1,
  label: 'Save',
  sweep: false,
  icon: undefined,
}
const BADGE: Own<svelte.GlassBadgeProps, 'span'> = {
  variant: 'count',
  label: 'New',
  count: 3,
  max: 99,
  hideZero: true,
  speed: 1,
  tint: 0.5,
  dotColor: 'red',
  announce: true,
  tier: 'css',
}
const PRESS = { pressSpeed: 16, pressBounce: 0.4, tier: 'css' } as const
const SWITCH: Own<svelte.GlassSwitchProps, 'input'> = {
  ...PRESS,
  onCheckedChange: nothing,
  refraction: 26,
  lensScale: 1.5,
  knobBounce: 0.3,
}
const CHECKBOX: Own<svelte.GlassCheckboxProps, 'input'> = {
  ...PRESS,
  shape: 'circle',
  onCheckedChange: nothing,
  swell: 1.1,
}
const SLIDER: Own<svelte.GlassSliderProps, 'input'> = {
  ...PRESS,
  onValueChange: nothing,
  label: 'Volume',
  showValue: true,
  refraction: 30,
  restFrost: 1,
  lensScale: 1,
}
const INPUT: Own<svelte.GlassInputProps, 'input'> = {
  ...PANE,
  onValueChange: nothing,
  start: '@',
  end: '.com',
  clearable: true,
  clearLabel: 'Clear',
  shake: true,
  inputClass: 'x',
}
const COUNTER: Own<svelte.GlassCounterProps, 'span'> = {
  value: 12,
  follow: true,
  locales: 'en',
  format: { minimumFractionDigits: 1 },
}
const REEL: Own<svelte.GlassDateReelProps, 'div'> = {
  mode: 'date',
  value: '2026-12-10',
  defaultValue: '2026-12-09',
  onValueChange: nothing,
  min: '2026-01-01',
  max: '2026-12-31',
  hourCycle: 24,
  locale: 'en',
  minuteStep: 5,
  intro: false,
  disabled: false,
  readOnly: false,
  name: 'when',
  form: 'f',
}
const SLIDE: Own<svelte.GlassSlideToConfirmProps, 'div'> = {
  label: 'Slide',
  onConfirm: nothing,
  onConfirmError: nothing,
  pendingLabel: 'Sending',
  successLabel: 'Sent',
  errorLabel: 'Failed',
  threshold: 0.9,
  resetAfter: 0,
  hint: false,
  shimmer: false,
  icon: undefined,
  size: 'lg',
  ink: 'white',
  fill: true,
  mirror: false,
  disabled: false,
  tier: 'css',
}
const TABS: Own<svelte.GlassTabsProps, 'div'> = {
  options: [{ value: 'a', label: 'A' }],
  value: 'a',
  defaultValue: 'a',
  icon: undefined,
  label: undefined,
  onValueChange: nothing,
  orientation: 'vertical',
  activation: 'manual',
  name: 'tab',
  size: 'sm',
  tier: 'css',
}
const SEARCH: Own<svelte.GlassSearchProps, 'div'> = {
  layers: [{ value: 'apps', label: 'Apps', items: [{ value: 'notes', label: 'Notes' }] }],
  label: 'Search',
  name: 'q',
  disabled: false,
  onAction: nothing,
  query: 'n',
  defaultQuery: '',
  onQueryChange: nothing,
  layer: null,
  defaultLayer: null,
  onLayerChange: nothing,
  layersAfter: 2000,
  arrive: false,
  empty: 'None',
  status: String,
  limit: 5,
  icon: undefined,
  material: 'clear',
  tint: 0.5,
  blur: 3,
  optics: { saturation: 1 },
  tempo: 'quick',
  backdrop,
  tier: 'css',
}
const SELECT: Own<svelte.GlassSelectProps, 'select'> = {
  label: 'City',
  options: [{ value: 'a', label: 'Antwerp' }],
  onValueChange: nothing,
  search: 'Search',
  empty: 'None',
  status: String,
  onOpenChange: nothing,
  sideOffset: 4,
  tint: 0.5,
  blur: 3,
  backdrop,
  live: true,
  tier: 'css',
  tempo: 'quick',
}
const ITEM: Own<svelte.GlassMenuItemProps, 'button'> = { onSelect: nothing, destructive: true }
const CHECK_ITEM: Own<svelte.GlassMenuCheckboxItemProps, 'button'> = {
  onSelect: nothing,
  checked: true,
  defaultChecked: true,
  onCheckedChange: nothing,
}
const RADIOS: Own<svelte.GlassMenuRadioGroupProps, 'div'> = {
  value: 'left',
  defaultValue: 'left',
  onValueChange: nothing,
}
const CLOSE: Own<svelte.GlassDialogCloseProps, 'button'> = { variant: 'solid', action: nothing }
const POPOVER_CLOSE: Own<svelte.GlassPopoverCloseProps, 'button'> = { variant: 'solid' }
const ACCORDION_ITEM: Own<svelte.GlassAccordionItemProps, 'div'> = { value: 'one', disabled: false }
const FOOTER: Own<svelte.GlassDialogFooterProps, 'div'> = { stack: true }

/** Options that HTML has a name for too, so `Own` leaves them out. */
const NAMED = { size: 'lg', color: 'red' } as const

const CASES: [name: string, options: object[], page: ReturnType<Case['svelte']>][] = [
  ['Glass', [GLASS], page(svelte.Glass, GLASS)],
  ['GlassButton', [BUTTON], page(svelte.GlassButton, BUTTON)],
  ['GlassCard', [CARD], page(svelte.GlassCard, CARD)],
  ['GlassActionButton', [ACTION], page(svelte.GlassActionButton, ACTION)],
  ['GlassBadge', [BADGE, NAMED], page(svelte.GlassBadge, { ...BADGE, color: 'red' })],
  ['GlassSwitch', [SWITCH, NAMED], page(svelte.GlassSwitch, { ...SWITCH, ...NAMED })],
  ['GlassCheckbox', [CHECKBOX, NAMED], page(svelte.GlassCheckbox, { ...CHECKBOX, ...NAMED })],
  ['GlassSlider', [SLIDER, NAMED], page(svelte.GlassSlider, { ...SLIDER, ...NAMED })],
  ['GlassInput', [INPUT, NAMED], page(svelte.GlassInput, { ...INPUT, size: 'lg' })],
  ['GlassCounter', [COUNTER], page(svelte.GlassCounter, COUNTER)],
  ['GlassDateReel', [REEL], page(svelte.GlassDateReel, REEL)],
  ['GlassSlideToConfirm', [SLIDE, NAMED], page(svelte.GlassSlideToConfirm, { ...SLIDE, ...NAMED })],
  ['GlassSelect', [SELECT], page(svelte.GlassSelect, SELECT)],
  ['GlassSearch', [SEARCH], page(svelte.GlassSearch, SEARCH)],
  ['GlassTabs', [TABS], page(Options, { tabs: TABS })],
  ['GlassButtonGroup', [GROUP, GROUP_ITEM], page(Options, { group: { root: GROUP, item: GROUP_ITEM } })],
  [
    'GlassAccordion',
    [ACCORDION, ACCORDION_ITEM, CONTROL],
    page(Options, { accordion: { root: ACCORDION, item: ACCORDION_ITEM, control: CONTROL } }),
  ],
  [
    'GlassDialog',
    [TRIGGER, DIALOG, FOOTER, CLOSE],
    page(Options, { dialog: { trigger: TRIGGER, content: DIALOG, footer: FOOTER, close: CLOSE } }),
  ],
  [
    'GlassPopover',
    [TRIGGER, POPOVER, POPOVER_CLOSE],
    page(Options, { popover: { trigger: TRIGGER, content: POPOVER, close: POPOVER_CLOSE } }),
  ],
  [
    'GlassMenu',
    [TRIGGER, MENU, ITEM, CHECK_ITEM, RADIOS],
    page(Options, { menu: { trigger: TRIGGER, content: MENU, item: ITEM, check: CHECK_ITEM, radios: RADIOS } }),
  ],
]

afterEach(cleanup)

describe('the options of a component stay off its elements', () => {
  it.each(CASES)('%s', (_, options, { component, props }) => {
    const host = render(component, props)
    expect(host.childElementCount).toBeGreaterThan(0)
    expect(leaked(host, options)).toEqual([])
  })
})

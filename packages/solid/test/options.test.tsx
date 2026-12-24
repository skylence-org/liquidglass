import type { ComponentProps, JSX } from 'solid-js'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { leaked } from '../../react/src/test-helpers.ts'
import * as lg from '../src/index.ts'
import { cleanup, mount } from './helpers.ts'

// An option of a component is not an attribute of its element. Each component is rendered here with every option its type
// adds to the element's own props (`Own` makes the type checker ask for a new one), and the attributes are read.

type Own<P, T extends keyof JSX.IntrinsicElements> = Required<Omit<P, keyof ComponentProps<T>>>

const nothing = (): void => {}
const backdrop = document.createElement('canvas')

const GLASS: Own<lg.GlassProps, 'div'> = {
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
const BUTTON: Own<lg.GlassButtonProps, 'button'> = {
  ...GLASS,
  size: 'lg',
  icon: '+',
  iconPosition: 'start',
  tempo: 'quick',
}
const CONTROL: Own<lg.GlassAccordionControlProps, 'button'> = { ...GLASS, tempo: 'quick' }
const TRIGGER: Own<lg.GlassMenuTriggerProps, 'button'> = { ...BUTTON, as: lg.GlassButton }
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
const CARD: Own<lg.GlassCardProps, 'div'> = { ...PANE, material: 'clear' }
const MENU: Own<lg.GlassMenuContentProps, 'div'> = { ...PLACED, loop: true }
const POPOVER: Own<lg.GlassPopoverContentProps, 'div'> = { ...PLACED, over: 'center', from: 'top' }
const DIALOG: Own<lg.GlassDialogContentProps, 'dialog'> = {
  ...PANE,
  dim: 0.4,
  inline: true,
  closeOnEscape: true,
  closeOnOutsidePress: true,
}
const ACCORDION: Own<lg.GlassAccordionProps, 'div'> = {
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
const GROUP: Own<lg.GlassButtonGroupProps, 'div'> = {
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
  onValueChange: nothing,
  tempo: 'quick',
}
const GROUP_ITEM: Own<lg.GlassButtonGroupItemProps, 'button'> = { reveal: 'Bold' }
const ACTION: Own<lg.GlassActionButtonProps, 'button'> = {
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
  sweep: false,
  icon: '+',
}
const BADGE: Own<lg.GlassBadgeProps, 'span'> = {
  variant: 'count',
  label: 'New',
  count: 3,
  max: 99,
  hideZero: true,
  speed: 1,
  tint: 0.5,
  dotColor: 'red',
  color: 'red',
  announce: true,
  tier: 'css',
}
const PRESS = { pressSpeed: 16, pressBounce: 0.4, tier: 'css' } as const
const SWITCH: Own<lg.GlassSwitchProps, 'input'> = {
  ...PRESS,
  defaultChecked: true,
  color: 'red',
  onCheckedChange: nothing,
  refraction: 26,
  lensScale: 1.5,
  knobBounce: 0.3,
}
const CHECKBOX: Own<lg.GlassCheckboxProps, 'input'> = {
  ...PRESS,
  shape: 'circle',
  defaultChecked: true,
  color: 'red',
  onCheckedChange: nothing,
  swell: 1.1,
}
const SLIDER: Own<lg.GlassSliderProps, 'input'> = {
  ...PRESS,
  defaultValue: 40,
  color: 'red',
  onValueChange: nothing,
  label: 'Volume',
  showValue: true,
  refraction: 30,
  restFrost: 1,
  lensScale: 1,
}
const INPUT: Own<lg.GlassInputProps, 'input'> = {
  ...PANE,
  defaultValue: 'jo',
  onValueChange: nothing,
  start: '@',
  end: '.com',
  clearable: true,
  clearLabel: 'Clear',
  shake: true,
  inputClass: 'x',
}
const COUNTER: Own<lg.GlassCounterProps, 'span'> = {
  value: 12,
  follow: true,
  locales: 'en',
  format: { minimumFractionDigits: 1 },
}
const REEL: Own<lg.GlassDateReelProps, 'div'> = {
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
const SLIDE: Own<lg.GlassSlideToConfirmProps, 'div'> = {
  onConfirm: nothing,
  onConfirmError: nothing,
  pendingLabel: 'Sending',
  successLabel: 'Sent',
  errorLabel: 'Failed',
  threshold: 0.9,
  resetAfter: 0,
  hint: false,
  shimmer: false,
  icon: '>',
  size: 'lg',
  color: 'red',
  ink: 'white',
  fill: true,
  mirror: false,
  disabled: false,
  tier: 'css',
}
const TABS: Own<lg.GlassTabsProps, 'div'> = {
  options: [{ value: 'a', label: 'A' }],
  value: 'a',
  defaultValue: 'a',
  onValueChange: nothing,
  orientation: 'vertical',
  activation: 'manual',
  name: 'tab',
  size: 'sm',
  tier: 'css',
}
const SEARCH: Own<lg.GlassSearchProps, 'div'> = {
  layers: [{ value: 'apps', label: 'Apps', icon: () => 'A', items: [{ value: 'notes', label: 'Notes' }] }],
  label: 'Search',
  placeholder: 'Search',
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
  material: 'clear',
  tint: 0.5,
  blur: 3,
  optics: { saturation: 1 },
  tempo: 'quick',
  backdrop,
  tier: 'css',
}
const SELECT: Own<lg.GlassSelectProps, 'select'> = {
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
  placeholder: 'Choose',
  defaultValue: 'a',
}
const ITEM: Own<lg.GlassMenuItemProps, 'button'> = { destructive: true }
const CHECK_ITEM: Own<lg.GlassMenuCheckboxItemProps, 'button'> = {
  checked: true,
  defaultChecked: true,
  onCheckedChange: nothing,
}
const CLOSE: Own<lg.GlassDialogCloseProps, 'button'> = { variant: 'solid', action: nothing }
const POPOVER_CLOSE: Own<lg.GlassPopoverCloseProps, 'button'> = { variant: 'solid' }
const ACCORDION_ITEM: Own<lg.GlassAccordionItemProps, 'div'> = { value: 'one', disabled: false }
const FOOTER: Own<lg.GlassDialogFooterProps, 'div'> = { stack: true }

const CASES: [name: string, options: object[], node: () => JSX.Element][] = [
  ['Glass', [GLASS], () => <lg.Glass {...GLASS} />],
  ['GlassButton', [BUTTON], () => <lg.GlassButton {...BUTTON} />],
  ['GlassCard', [CARD], () => <lg.GlassCard {...CARD} />],
  ['GlassActionButton', [ACTION], () => <lg.GlassActionButton {...ACTION}>Save</lg.GlassActionButton>],
  ['GlassBadge', [BADGE], () => <lg.GlassBadge {...BADGE} />],
  ['GlassSwitch', [SWITCH, { size: '' }], () => <lg.GlassSwitch {...SWITCH} size="lg" />],
  ['GlassCheckbox', [CHECKBOX, { size: '' }], () => <lg.GlassCheckbox {...CHECKBOX} size="lg" />],
  ['GlassSlider', [SLIDER, { size: '' }], () => <lg.GlassSlider {...SLIDER} size="lg" />],
  ['GlassInput', [INPUT, { size: '' }], () => <lg.GlassInput {...INPUT} size="lg" />],
  ['GlassCounter', [COUNTER], () => <lg.GlassCounter {...COUNTER} />],
  ['GlassDateReel', [REEL], () => <lg.GlassDateReel {...REEL} />],
  ['GlassSlideToConfirm', [SLIDE], () => <lg.GlassSlideToConfirm {...SLIDE}>Slide</lg.GlassSlideToConfirm>],
  [
    'GlassTabs',
    [TABS],
    () => (
      <lg.GlassTabs {...TABS}>
        <lg.GlassTabPanel value="a">A</lg.GlassTabPanel>
      </lg.GlassTabs>
    ),
  ],
  ['GlassSelect', [SELECT], () => <lg.GlassSelect {...SELECT} />],
  ['GlassSearch', [SEARCH], () => <lg.GlassSearch {...SEARCH} />],
  [
    'GlassButtonGroup',
    [GROUP, GROUP_ITEM],
    () => (
      <lg.GlassButtonGroup {...GROUP}>
        <lg.GlassButtonGroupItem {...GROUP_ITEM} value="a">
          A
        </lg.GlassButtonGroupItem>
      </lg.GlassButtonGroup>
    ),
  ],
  [
    'GlassAccordion',
    [ACCORDION, CONTROL, ACCORDION_ITEM],
    () => (
      <lg.GlassAccordion {...ACCORDION}>
        <lg.GlassAccordionPrevious {...CONTROL} />
        <lg.GlassAccordionNext {...CONTROL} />
        <lg.GlassAccordionList>
          <lg.GlassAccordionItem {...ACCORDION_ITEM}>
            <lg.GlassAccordionTrigger>One</lg.GlassAccordionTrigger>
            <lg.GlassAccordionContent>First</lg.GlassAccordionContent>
          </lg.GlassAccordionItem>
        </lg.GlassAccordionList>
        <lg.GlassAccordionClose {...CONTROL} />
      </lg.GlassAccordion>
    ),
  ],
  [
    'GlassDialog',
    [TRIGGER, DIALOG, FOOTER, CLOSE],
    () => (
      <lg.GlassDialog defaultOpen>
        <lg.GlassDialogTrigger {...TRIGGER} />
        <lg.GlassDialogContent {...DIALOG}>
          <lg.GlassDialogFooter {...FOOTER}>
            <lg.GlassDialogClose {...CLOSE} value="save" />
          </lg.GlassDialogFooter>
        </lg.GlassDialogContent>
      </lg.GlassDialog>
    ),
  ],
  [
    'GlassPopover',
    [TRIGGER, POPOVER, POPOVER_CLOSE],
    () => (
      <lg.GlassPopover defaultOpen>
        <lg.GlassPopoverTrigger {...TRIGGER} />
        <lg.GlassPopoverContent {...POPOVER}>
          <lg.GlassPopoverClose {...POPOVER_CLOSE} />
        </lg.GlassPopoverContent>
      </lg.GlassPopover>
    ),
  ],
  [
    'GlassMenu',
    [TRIGGER, MENU, ITEM, CHECK_ITEM, { value: '', onValueChange: '' }],
    () => (
      <lg.GlassMenu defaultOpen>
        <lg.GlassMenuTrigger {...TRIGGER} />
        <lg.GlassMenuContent {...MENU}>
          <lg.GlassMenuItem {...ITEM} value="copy" />
          <lg.GlassMenuCheckboxItem {...CHECK_ITEM} value="grid" />
          <lg.GlassMenuRadioGroup value="left" onValueChange={nothing}>
            <lg.GlassMenuRadioItem value="left" />
          </lg.GlassMenuRadioGroup>
        </lg.GlassMenuContent>
      </lg.GlassMenu>
    ),
  ],
]

afterEach(cleanup)

describe('the options of a component stay off its elements', () => {
  it.each(CASES)('%s', async (_, options, node) => {
    const host = await mount(node)
    expect(host.childElementCount).toBeGreaterThan(0)
    expect(leaked(host, options)).toEqual([])
  })
})

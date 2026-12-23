import { signal } from '@angular/core'
import * as kit from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { frames, loadGlassCss, must, render } from './helpers.ts'

// What a component asks for is its owner's to answer. A change the owner refuses leaves nothing behind in the component,
// and an owner that takes the component away in its answer hears no more of it.
beforeAll(loadGlassCss)
afterEach(() => {
  vi.restoreAllMocks()
})

const imports = [
  kit.GlassAccordion,
  kit.GlassAccordionContent,
  kit.GlassAccordionItem,
  kit.GlassAccordionList,
  kit.GlassAccordionTrigger,
  kit.GlassButtonGroup,
  kit.GlassButtonGroupItem,
  kit.GlassDialog,
  kit.GlassDialogContent,
  kit.GlassDialogTrigger,
  kit.GlassMenu,
  kit.GlassMenuCheckboxItem,
  kit.GlassMenuContent,
  kit.GlassMenuRadioGroup,
  kit.GlassMenuRadioItem,
  kit.GlassMenuTrigger,
  kit.GlassPopover,
  kit.GlassPopoverContent,
  kit.GlassPopoverTrigger,
  kit.GlassSearch,
  kit.GlassTabs,
]
const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const ASK = '#ask, [data-value="ask"]'
/** Uses the control that asks for the change. */
const press = async (control = ASK): Promise<void> => {
  const ask = get(control)
  if (ask instanceof HTMLInputElement) {
    ask.value = 'typed'
    ask.dispatchEvent(new Event('input', { bubbles: true }))
  } else ask.click()
  await frames(2)
}
const attribute = (name: string) => (): string | null => get(ASK).getAttribute(name)
const options = [
  { value: 'first', label: 'First' },
  { value: 'ask', label: 'Ask' },
]

const popups: Record<string, string> = {
  popover: `<ng-container lgGlassPopover OPEN><button lgGlassPopoverTrigger id="ask">Open</button>
    <div lgGlassPopoverContent>In it</div></ng-container>`,
  menu: `<ng-container lgGlassMenu OPEN><button lgGlassMenuTrigger id="ask">Open</button>
    <div lgGlassMenuContent>In it</div></ng-container>`,
  dialog: `<ng-container lgGlassDialog OPEN><button lgGlassDialogTrigger id="ask">Open</button>
    <dialog lgGlassDialogContent>In it</dialog></ng-container>`,
}

/** A component its owner keeps at `value()`: what that is, what the component shows of it, and what it shows as its own. */
type Case = {
  template: string
  control?: string
  value: unknown
  shows: () => string | null
  kept: string
  own: string
}
const expanded = attribute('aria-expanded')
const checked = attribute('aria-checked')
const cases: Record<string, Case> = {
  ...Object.fromEntries(
    Object.entries(popups).map(([name, template]): [string, Case] => [
      name,
      {
        template: template.replace('OPEN', '[open]="value()"'),
        value: false,
        shows: expanded,
        kept: 'false',
        own: 'false',
      },
    ]),
  ),
  tabs: {
    template: '<div lgGlassTabs tier="css" [options]="options" [value]="value()"></div>',
    value: 'first',
    shows: attribute('aria-selected'),
    kept: 'false',
    own: 'false',
  },
  'button group': {
    template: `<div lgGlassButtonGroup tier="css" selection="multiple" [value]="value()">
      <button lgGlassButtonGroupItem value="a" id="ask">A</button></div>`,
    value: [],
    shows: attribute('aria-pressed'),
    kept: 'false',
    own: 'false',
  },
  accordion: {
    template: `<div lgGlassAccordion tier="css" [value]="value()"><div lgGlassAccordionList><div lgGlassAccordionItem value="a">
      <h3 lgGlassAccordionTrigger>A</h3><div lgGlassAccordionContent>B</div></div></div></div>`,
    control: '[data-glass-accordion-trigger]',
    value: [],
    shows: () => get('[data-glass-accordion-trigger]').getAttribute('aria-expanded'),
    kept: 'false',
    own: 'false',
  },
  'menu checkbox': {
    template: `<ng-container lgGlassMenu defaultOpen><button lgGlassMenuTrigger>Open</button><div lgGlassMenuContent>
      <button lgGlassMenuCheckboxItem id="ask" [checked]="value()">A</button></div></ng-container>`,
    value: false,
    shows: checked,
    kept: 'false',
    own: 'false',
  },
  'menu radio group': {
    template: `<ng-container lgGlassMenu defaultOpen><button lgGlassMenuTrigger>Open</button><div lgGlassMenuContent>
      <div lgGlassMenuRadioGroup [value]="value()"><button lgGlassMenuRadioItem value="a" id="ask">A</button></div>
    </div></ng-container>`,
    value: 'other',
    shows: checked,
    kept: 'false',
    own: 'false',
  },
  search: {
    template: '<div lgGlassSearch tier="css" label="Search" [layers]="[]" [query]="value()"></div>',
    control: 'input[role="combobox"]',
    value: 'kept',
    shows: () => (get('input[role="combobox"]') as HTMLInputElement).value,
    kept: 'kept',
    own: '',
  },
}

describe('a change its owner refuses', () => {
  it.each(Object.entries(cases))('is not there when the owner lets go of it: %s', async (_name, one) => {
    const value = signal<unknown>(one.value)
    const fixture = await render(one.template, imports, { value, options })
    await press(one.control)
    expect(one.shows()).toBe(one.kept)
    value.set(undefined)
    await fixture.whenStable()
    await frames(2)
    expect(one.shows()).toBe(one.own)
  })
})

describe('an owner that takes a popup away as it opens', () => {
  it.each(Object.entries(popups))(
    'hears nothing after that, and Angular has nothing to say: %s',
    async (_name, popup) => {
      const there = signal(true)
      const details = vi.fn<(change: unknown) => void>()
      const told = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')]
      // (Taken away at once, as an owner does that destroys a component it made itself.)
      const template = popup.replace('OPEN', '(openChange)="gone()" (openChangeDetails)="details($event)"')
      const fixture = await render(`@if (there()) {${template}}`, imports, {
        there,
        details,
        gone: () => {
          there.set(false)
          fixture.detectChanges()
        },
      })
      await press()
      expect(document.querySelector('#ask')).toBeNull()
      expect(details).not.toHaveBeenCalled()
      expect(told.flatMap((spy) => spy.mock.calls)).toEqual([])
    },
  )
})

import type { DebugNode, Type } from '@angular/core'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { SIGNAL } from '@angular/core/primitives/signals'
import * as kit from '@skylence-ai/liquidglass-angular'
import { describe, expect, it } from 'vite-plus/test'

import { render, type Host } from './helpers.ts'

// An input bound to `undefined` is one that was left out, as a prop is in the other packages. One that reads its value
// through a transform can get that wrong (`numberAttribute(undefined)` is NaN), so each of them is bound here.

/** The classes a template can use, by the name they are exported under first (the dropdown menu's are the menu's). */
const classes = new Map<string, Type<unknown>>()
for (const [name, value] of Object.entries(kit)) {
  const isClass = typeof value === 'function' && ('ɵcmp' in value || 'ɵdir' in value)
  if (isClass && ![...classes.values()].includes(value as Type<unknown>)) classes.set(name, value as Type<unknown>)
}
/** The names of a class's inputs, as Angular's compiler wrote them down. */
function inputsOf(type: Type<unknown>): string[] {
  const { ɵcmp, ɵdir } = type as { ɵcmp?: { inputs: object }; ɵdir?: { inputs: object } }
  return Object.keys((ɵcmp ?? ɵdir)?.inputs ?? {})
}

/** Every class that has inputs, in a page. `{Name}` is where the bindings of that class go. */
const pages: Record<string, string> = {
  glass: `<lg-glass {Glass}>A</lg-glass><div lgGlass {GlassDirective}>B</div><div lgGlassCard {GlassCard}>C</div>`,
  buttons: `<button lgGlassButton {GlassButton}>A</button>
    <button lgGlassActionButton label="Pay" [action]="run" {GlassActionButton}></button>
    <div lgGlassButtonGroup {GlassButtonGroup}><button lgGlassButtonGroupItem {GlassButtonGroupItem}>A</button></div>`,
  numbers: `<span lgGlassBadge {GlassBadge}>A</span><span lgGlassCounter [value]="3" {GlassCounter}></span>`,
  controls: `<span lgGlassSwitch {GlassSwitch}></span><span lgGlassCheckbox {GlassCheckbox}></span>
    <div lgGlassSlider {GlassSlider}></div><div lgGlassDateReel {GlassDateReel}></div>
    <div lgGlassSlideToConfirm label="Slide" [confirm]="run" {GlassSlideToConfirm}></div>`,
  fields: `<div lgGlassInput {GlassInput}></div><div lgGlassInputError {GlassInputError}>No</div>
    <div lgGlassSelect label="Role" [options]="options" {GlassSelect}></div>
    <div lgGlassSearch label="Search" [layers]="[]" {GlassSearch}></div>`,
  tabs: `<div lgGlassTabs #range [options]="options" {GlassTabs}></div>
    <div lgGlassTabPanel [tabs]="range" value="a" {GlassTabPanel}></div>`,
  accordion: `<div lgGlassAccordion {GlassAccordion}><div lgGlassAccordionList>
      <div lgGlassAccordionItem value="a" {GlassAccordionItem}>
        <h3 lgGlassAccordionTrigger {GlassAccordionTrigger}>A</h3><div lgGlassAccordionContent {GlassAccordionContent}>B</div>
      </div></div>
    <span lgGlassAccordionPrevious {GlassAccordionPrevious}></span><span lgGlassAccordionNext {GlassAccordionNext}></span>
    <span lgGlassAccordionClose {GlassAccordionClose}></span></div>`,
  dialog: `<ng-container lgGlassDialog {GlassDialog}><dialog lgGlassDialogContent {GlassDialogContent}>
    <div lgGlassDialogFooter {GlassDialogFooter}><button lgGlassDialogClose {GlassDialogClose}>A</button></div>
  </dialog></ng-container>`,
  popover: `<ng-container lgGlassPopover {GlassPopover}><button lgGlassPopoverTrigger>A</button>
    <div lgGlassPopoverContent {GlassPopoverContent}><button lgGlassPopoverClose {GlassPopoverClose}>B</button></div>
  </ng-container>`,
  menus: `<ng-container lgGlassDropdownMenu {GlassDropdownMenu}><button lgGlassDropdownMenuTrigger>A</button>
      <div lgGlassDropdownMenuContent {GlassDropdownMenuContent}></div></ng-container>
    <ng-container lgGlassMenu><button lgGlassMenuTrigger>A</button><div lgGlassMenuContent {GlassMenuContent}>
      <button lgGlassMenuItem {GlassDropdownMenuItem}>A</button>
      <button lgGlassMenuCheckboxItem {GlassMenuCheckboxItem}>B</button>
      <div lgGlassMenuRadioGroup {GlassMenuRadioGroup}>
        <button lgGlassMenuRadioItem value="a" {GlassMenuRadioItem}>C</button></div>
      <div lgGlassMenuSub><button lgGlassMenuSubTrigger {GlassMenuSubTrigger}>D</button>
        <div lgGlassMenuSubContent {GlassMenuSubContent}></div></div>
    </div></ng-container>`,
  toasts: `<ng-container lgGlassToaster {GlassToaster} />`,
}
const fields = { run: (): void => {}, options: [{ value: 'a', label: 'A' }], none: undefined }

/** What each input with a transform holds in a page, by class and name. (A required one has no default to go back to.) */
function transformed(fixture: ComponentFixture<Host>, template: string): Record<string, unknown> {
  const held: Record<string, unknown> = {}
  const nodes = fixture.debugElement.queryAllNodes(() => true)
  for (const [, name = ''] of template.matchAll(/\{(?<name>Glass\w*)\}/gu)) {
    const type = classes.get(name)
    if (type === undefined) throw new Error(`${name} is not exported`)
    const at: DebugNode | undefined = nodes.find((node) => node.providerTokens.includes(type))
    if (at === undefined) throw new Error(`${name} is not in the page`)
    const there = at.injector.get(type) as Record<string, (() => unknown) & { [SIGNAL]?: { transformFn?: unknown } }>
    for (const input of inputsOf(type)) {
      const read = there[input]
      if (read?.[SIGNAL]?.transformFn === undefined || (name === 'GlassCounter' && input === 'value')) continue
      held[`${name}.${input}`] = read()
    }
  }
  return held
}

describe('inputs with a transform', () => {
  it.each(Object.entries(pages))('bound to undefined, each is its default: %s', async (_name, template) => {
    const imports = [...classes.values()]
    const plain = template.replaceAll(/\{Glass\w*\}/gu, '')
    const defaults = transformed(await render(plain, imports, fields), template)
    expect(Object.keys(defaults).length).toBeGreaterThan(0)
    const bound = template.replaceAll(/\{(?<name>Glass\w*)\}/gu, (_mark, name: string) =>
      Object.keys(defaults)
        .filter((key) => key.startsWith(`${name}.`))
        .map((key) => `[${key.slice(name.length + 1)}]="none"`)
        .join(' '),
    )
    TestBed.resetTestingModule()
    expect(transformed(await render(bound, imports, fields), template)).toEqual(defaults)
  })

  it('are all looked at: every class with inputs is on a page', () => {
    const marked = Object.values(pages).flatMap((page) =>
      [...page.matchAll(/\{(?<name>Glass\w*)\}/gu)].map((m) => m[1]),
    )
    const given = [...classes].filter(([, type]) => inputsOf(type).length > 0).map(([name]) => name)
    expect(new Set(marked)).toEqual(new Set(given))
  })
})

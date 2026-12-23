import { Component, input, signal } from '@angular/core'
import {
  GlassAccordion,
  GlassButton,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuTrigger,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
  GlassSearch,
  GlassSelect,
  glassTempo,
  injectGlassTempo,
  setGlassTempo,
  type GlassTempo,
} from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { frames, loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)
afterEach(() => {
  setGlassTempo('default')
})

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const mark = (selector: string): string | undefined => get(selector).dataset['glassTempo']
/** The marks of the accordion and of the search field. */
const marks = (): (string | undefined)[] => [mark('[data-glass-accordion]'), mark('[data-glass-field]')]
/** How long the popup takes to open, in ms: the duration of the `scale` of its open transition. */
const opensIn = (): number => {
  const { transitionProperty, transitionDuration } = getComputedStyle(get('[data-glass-popup]'))
  const at = transitionProperty.split(', ').indexOf('scale')
  return Number(must(transitionDuration.split(', ')[at]).replace(/s$/u, '')) * 1000
}

@Component({ selector: 'output[reader]', template: '{{ tempo() }}' })
class Reader {
  readonly own = input<GlassTempo>()
  protected readonly tempo = injectGlassTempo(this.own)
}

describe('the page tempo', () => {
  it('is read by injectGlassTempo, which follows it unless it is given one', async () => {
    const own = signal<GlassTempo | null>(null)
    const fixture = await render('<output reader [own]="own() ?? undefined"></output>', [Reader], { own })
    expect(get('output').textContent).toBe('default')
    setGlassTempo('quick')
    await fixture.whenStable()
    expect([get('output').textContent, glassTempo()]).toEqual(['quick', 'quick'])
    own.set('default')
    await fixture.whenStable()
    expect(get('output').textContent).toBe('default')
  })

  it('marks an accordion and a search field, and their own tempo is over it', async () => {
    const own = signal<GlassTempo | null>(null)
    const fixture = await render(
      `<div lgGlassAccordion tier="css" [tempo]="own() ?? undefined"></div>
        <div lgGlassSearch tier="css" label="Search" [layers]="[]" [tempo]="own() ?? undefined"></div>`,
      [GlassAccordion, GlassSearch],
      { own },
    )
    expect(marks()).toEqual([undefined, undefined])
    setGlassTempo('quick')
    await fixture.whenStable()
    expect(marks()).toEqual(['quick', 'quick'])
    own.set('default')
    await fixture.whenStable()
    expect(marks()).toEqual([undefined, undefined])
  })

  it('a button carries its own', async () => {
    await render('<button lgGlassButton id="b" tier="css" tempo="quick">Save</button>', [GlassButton])
    expect(mark('#b')).toBe('quick')
  })
})

const POPUPS = [
  {
    name: 'GlassMenu',
    template: `<ng-container lgGlassMenu defaultOpen [tempo]="own() ?? undefined">
      <button lgGlassButton lgGlassMenuTrigger tier="css">Edit</button>
      <div lgGlassMenuContent tier="css"><button lgGlassMenuItem>Copy</button></div>
    </ng-container>`,
    imports: [GlassButton, GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuTrigger],
  },
  {
    name: 'GlassDropdownMenu',
    template: `<ng-container lgGlassDropdownMenu defaultOpen [tempo]="own() ?? undefined">
      <button lgGlassButton lgGlassDropdownMenuTrigger tier="css">Options</button>
      <div lgGlassDropdownMenuContent tier="css"><button lgGlassDropdownMenuItem>Rename</button></div>
    </ng-container>`,
    imports: [
      GlassButton,
      GlassDropdownMenu,
      GlassDropdownMenuContent,
      GlassDropdownMenuItem,
      GlassDropdownMenuTrigger,
    ],
  },
  {
    name: 'GlassPopover',
    template: `<ng-container lgGlassPopover defaultOpen [tempo]="own() ?? undefined">
      <button lgGlassButton lgGlassPopoverTrigger tier="css">Share</button>
      <div lgGlassPopoverContent tier="css">Anyone with the link can view.</div>
    </ng-container>`,
    imports: [GlassButton, GlassPopover, GlassPopoverContent, GlassPopoverTrigger],
  },
  {
    name: 'GlassSelect',
    template: `<div lgGlassSelect tier="css" [tempo]="own() ?? undefined" label="Role" [options]="[{ value: 'a', label: 'Admin' }]"></div>`,
    imports: [GlassSelect],
  },
]

describe.each(POPUPS)('$name and the tempo', ({ template, imports }) => {
  it('opens in the page tempo or its own, and an open one takes another without shutting', async () => {
    const own = signal<GlassTempo | null>(null)
    const fixture = await render(template, imports, { own })
    document.querySelector<HTMLElement>('[data-glass-select-trigger]')?.click()
    await frames(2)
    const popup = get('[data-glass-popup]')
    const toggles: string[] = []
    popup.addEventListener('beforetoggle', (event) => {
      toggles.push(event.newState)
    })
    expect(opensIn()).toBe(400)
    setGlassTempo('quick')
    expect(opensIn()).toBe(250)
    own.set('default')
    await fixture.whenStable()
    expect(opensIn()).toBe(400)
    setGlassTempo('default')
    own.set('quick')
    await fixture.whenStable()
    expect(opensIn()).toBe(250)
    expect(toggles).toEqual([])
    expect(popup.matches(':popover-open')).toBe(true)
  })
})

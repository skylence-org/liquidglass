import {
  Directive,
  effect,
  inject,
  input,
  signal,
  TemplateRef,
  untracked,
  ViewContainerRef,
  type ViewRef,
} from '@angular/core'
import type { ComponentFixture } from '@angular/core/testing'
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTrigger,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
  GlassDropdownMenu,
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuTrigger,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
  GlassSelect,
} from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { frames, loadGlassCss, must, render, type Host } from './helpers.ts'

// A router that keeps its pages (`RouteReuseStrategy`) detaches the view of the one it leaves and inserts it again later:
// the page is off the document and not destroyed.
beforeAll(loadGlassCss)

/** Keeps one view as such a router does: on the page while `kept`, and detached, not destroyed, while not. */
@Directive({ selector: '[kept]' })
class Kept {
  readonly kept = input.required<boolean>()

  constructor() {
    const slot = inject(ViewContainerRef)
    const template = inject<TemplateRef<unknown>>(TemplateRef)
    let view: ViewRef | null = null
    effect(() => {
      const here = this.kept()
      untracked(() => {
        if (!here) slot.detach()
        else if (view === null) view = slot.createEmbeddedView(template)
        else slot.insert(view)
      })
    })
  }
}

const imports = [
  Kept,
  GlassDialog,
  GlassDialogContent,
  GlassDialogTrigger,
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
  GlassSelect,
]
const popups: Record<string, (root: string) => string> = {
  dialog: (root) => `<ng-container lgGlassDialog ${root}>
    <button lgGlassDialogTrigger id="t">Open</button><dialog lgGlassDialogContent><button>In it</button></dialog>
  </ng-container>`,
  'dialog beside the page': (root) => `<ng-container lgGlassDialog [modal]="false" ${root}>
    <button lgGlassDialogTrigger id="t">Open</button><dialog lgGlassDialogContent><button>In it</button></dialog>
  </ng-container>`,
  popover: (root) => `<ng-container lgGlassPopover ${root}>
    <button lgGlassPopoverTrigger id="t">Open</button><div lgGlassPopoverContent><button>In it</button></div>
  </ng-container>`,
  menu: (root) => `<ng-container lgGlassMenu ${root}>
    <button lgGlassMenuTrigger id="t">Open</button><div lgGlassMenuContent><button lgGlassMenuItem>Copy</button></div>
  </ng-container>`,
  'dropdown menu': (root) => `<ng-container lgGlassDropdownMenu ${root}>
    <button lgGlassDropdownMenuTrigger id="t">Open</button>
    <div lgGlassDropdownMenuContent><button lgGlassDropdownMenuItem>Copy</button></div>
  </ng-container>`,
}
const select = (root: string): string => `<div lgGlassSelect label="Role" [options]="roles" ${root}></div>`
const roles = [{ value: 'admin', label: 'Admin' }]

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const trigger = (): HTMLElement => get('#t, [data-glass-select-trigger]')
/** Whether something is open, and what its trigger says. */
const state = (): [boolean, string | null] => [
  document.querySelector(':popover-open, dialog[open]') !== null,
  trigger().getAttribute('aria-expanded'),
]
const press = async (): Promise<void> => {
  trigger().click()
  await frames(2)
}
/** Escape as the page hears it: whether something took it. */
const escape = (): boolean => {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  document.dispatchEvent(event)
  return event.defaultPrevented
}
type Told = ReturnType<typeof vi.fn<(open: boolean) => void>>

/** A page with `popup` on it, and another that takes its place while `here` is false. */
async function pages(popup: string, told: Told): Promise<(there: boolean) => Promise<void>> {
  const here = signal(true)
  const fixture: ComponentFixture<Host> = await render(
    `<section *kept="here()">${popup}</section>@if (!here()) {<button type="button" id="other">Another page</button>}`,
    imports,
    { here, told, roles },
  )
  return async (there) => {
    here.set(there)
    await fixture.whenStable()
    await frames(2)
  }
}

/** The page that took its place is its own: it scrolls, and Escape, a press and focus are nobody else's. */
async function expectLetGo(told: Told): Promise<void> {
  expect(document.querySelector(':popover-open, dialog[open]')).toBeNull()
  expect(getComputedStyle(document.documentElement).overflow).not.toBe('hidden')
  expect(document.activeElement).toBe(document.body)
  told.mockClear()
  get('#other').focus()
  expect(escape()).toBe(false)
  get('#other').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  await frames(2)
  expect(document.activeElement).toBe(get('#other'))
  expect(told.mock.calls).toEqual([])
}

describe.each([...Object.entries(popups), ['select', select] as const])(
  'an open %s on a page the router keeps',
  (_name, popup) => {
    it('lets go of the page, and is shut when it is back: one press opens it', async () => {
      const told: Told = vi.fn<(open: boolean) => void>()
      const go = await pages(popup('(openChange)="told($event)"'), told)
      await press()
      expect(state()).toEqual([true, 'true'])
      await go(false)
      expect(told.mock.calls).toEqual([[true], [false]])
      await expectLetGo(told)
      await go(true)
      expect(state()).toEqual([false, 'false'])
      await press()
      expect(state()).toEqual([true, 'true'])
    })
  },
)

describe.each(Object.entries(popups))('an open %s on a page the router puts away', (_name, popup) => {
  it('tells its owner why it is shut', async () => {
    const told: Told = vi.fn<(open: boolean) => void>()
    const go = await pages(popup('(openChangeDetails)="told($event)"'), told)
    await press()
    await go(false)
    expect(told.mock.lastCall).toEqual([expect.objectContaining({ open: false, reason: 'hidden' })])
  })
})

describe.each(Object.entries(popups))('a %s its owner keeps open, on a page the router keeps', (_name, popup) => {
  it('lets go of the page, and is open when it is back', async () => {
    const told: Told = vi.fn<(open: boolean) => void>()
    const go = await pages(popup('[open]="true" (openChange)="told($event)"'), told)
    expect(state()).toEqual([true, 'true'])
    await go(false)
    expect(told.mock.calls).toEqual([])
    await expectLetGo(told)
    await go(true)
    expect(state()).toEqual([true, 'true'])
    expect(escape()).toBe(true)
    expect(told.mock.calls).toEqual([[false]])
  })
})

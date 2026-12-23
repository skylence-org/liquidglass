import { signal } from '@angular/core'
import {
  GlassButton,
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  type GlassPopoverChange,
} from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { frames, loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const imports = [
  GlassButton,
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
]
const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const trigger = (): HTMLElement => get('[aria-haspopup="dialog"]')
const content = (): HTMLElement => get('[data-glass-popup]')
const shown = (): boolean => content().matches(':popover-open')
const press = async (element: HTMLElement): Promise<void> => {
  element.click()
  await frames(2)
}
const escape = async (): Promise<void> => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await frames(2)
}
const heard = (): ReturnType<typeof vi.fn<(change: GlassPopoverChange) => void>> =>
  vi.fn<(change: GlassPopoverChange) => void>()

/** A popover, with these inputs on its root and on its pane, and what a press on its first close part does. */
const remind = (root = '', pane = '', hour = ''): string => `<ng-container lgGlassPopover ${root}>
    <button lgGlassButton lgGlassPopoverTrigger tier="css">Remind me</button>
    <div lgGlassPopoverContent tier="css" ${pane}>
      <h2 lgGlassPopoverTitle>Remind me</h2>
      <button lgGlassPopoverClose id="hour" ${hour}>In an hour</button>
      <button lgGlassPopoverClose id="last">Tomorrow</button>
    </div>
  </ng-container>`
/** The popover between two controls of the page, to move focus and presses to. */
const between = (pane = ''): string => `${remind('', pane)}
  <button type="button" id="after" style="position:fixed;bottom:20px;left:20px">after</button>
  <p id="blank" style="position:fixed;bottom:80px;left:20px;margin:0;padding:20px">nothing here</p>`

describe('GlassPopover', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await render(remind(), imports)
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    await press(trigger())
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(trigger().getAttribute('aria-controls')).toBe(content().id)
    expect(content().getAttribute('aria-labelledby')).toBe(get('h2').id)
    await escape()
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('starts open with defaultOpen, and a second press of the trigger is one change', async () => {
    const said = heard()
    await render(remind('defaultOpen (openChangeDetails)="said($event)"'), imports, { said })
    expect(shown()).toBe(true)
    await press(trigger())
    expect(shown()).toBe(false)
    expect(said.mock.calls).toEqual([[{ open: false, reason: 'trigger' }]])
  })

  it('a close part runs its click, then closes', async () => {
    const order: string[] = []
    const say = (what: string): void => void order.push(what)
    await render(
      remind('defaultOpen (openChangeDetails)="say($event.open + $event.reason)"', '', `(click)="say('hour')"`),
      imports,
      { say },
    )
    await press(get('#hour'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['hour', 'falseclose'])
  })

  it('a close part whose click is prevented keeps it open', async () => {
    await render(remind('defaultOpen', '', '(click)="$event.preventDefault()"'), imports)
    await press(get('#hour'))
    expect(shown()).toBe(true)
  })

  it('only asks when its owner keeps open: the owner opens and closes it', async () => {
    const open = signal(false)
    const said = heard()
    const fixture = await render(remind('[open]="open()" (openChangeDetails)="said($event)"'), imports, { open, said })
    await press(trigger())
    expect(said).toHaveBeenLastCalledWith({ open: true, reason: 'trigger' })
    expect(shown()).toBe(false)
    open.set(true)
    await fixture.whenStable()
    expect(shown()).toBe(true)
    await escape()
    expect(said).toHaveBeenLastCalledWith({ open: false, reason: 'escape' })
    expect(shown()).toBe(true)
    open.set(false)
    await fixture.whenStable()
    expect(shown()).toBe(false)
  })

  it('controlled: follows its owner, who keeps it with [(open)]', async () => {
    const open = signal(false)
    await render(remind('[(open)]="open"'), imports, { open })
    await press(trigger())
    expect([open(), shown()]).toEqual([true, true])
    await escape()
    expect([open(), shown()]).toEqual([false, false])
  })

  it('keeps focus on the control that had it, and stays open, when its look changes', async () => {
    const tint = signal(0.5)
    const fixture = await render(remind('', '[tint]="tint()" style="margin:3px"'), imports, { tint })
    await press(trigger())
    get('#last').focus()
    tint.set(0.7)
    await fixture.whenStable()
    expect(shown()).toBe(true)
    expect(document.activeElement).toBe(get('#last'))
    await escape()
    tint.set(0.6)
    await fixture.whenStable()
    expect([content().style.margin, content().style.position]).toEqual(['3px', ''])
  })

  it('is named by its trigger under an id of its own too, also when its glass is made again', async () => {
    const tint = signal(0.5)
    const fixture = await render(remind('', 'id="mine" [tint]="tint()"'), imports, { tint })
    expect([content().id, trigger().getAttribute('aria-controls')]).toEqual(['mine', 'mine'])
    tint.set(0.7)
    await fixture.whenStable()
    expect(content().style.getPropertyValue('--glass-card-tint')).toBe('70%')
    expect([content().id, trigger().getAttribute('aria-controls')]).toEqual(['mine', 'mine'])
  })

  it('takes a button of yours as its trigger: a press on it is the trigger, not outside', async () => {
    const said = heard()
    await render(
      `<ng-container lgGlassPopover (openChangeDetails)="said($event)">
        <button lgGlassPopoverTrigger type="button" id="mine">mine</button>
        <div lgGlassPopoverContent tier="css"><h2 lgGlassPopoverTitle>Title</h2></div>
      </ng-container>`,
      imports,
      { said },
    )
    expect(get('#mine').dataset['glass']).toBeUndefined()
    await press(get('#mine'))
    expect(shown()).toBe(true)
    expect(get('#mine').getAttribute('aria-expanded')).toBe('true')
    await press(get('#mine'))
    expect(shown()).toBe(false)
    expect(said.mock.calls.map(([{ open }]) => open)).toEqual([true, false])
  })

  it('takes its marks off as it is destroyed open', async () => {
    const there = signal(true)
    const fixture = await render(`@if (there()) {${remind('defaultOpen')}}`, imports, { there })
    expect(shown()).toBe(true)
    const was = content()
    expect(was.dataset['state']).toBe('open')
    there.set(false)
    await fixture.whenStable()
    expect(was.dataset['state']).toBeUndefined()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })
})

describe('GlassPopover and the rest of the page', () => {
  it('closes when focus goes on, on a press outside, and when Tab leaves its last control', async () => {
    await render(between(), imports)
    await press(trigger())
    get('#after').focus()
    await frames(2)
    expect(shown()).toBe(false)
    await press(trigger())
    await userEvent.click(get('#blank'))
    await frames(2)
    expect(shown()).toBe(false)
    await press(trigger())
    get('#last').focus()
    await userEvent.keyboard('{Tab}')
    await frames(2)
    expect(document.activeElement).toBe(get('#after'))
    expect(shown()).toBe(false)
  })

  it('stays open through all three with closeOnOutsidePress false, and still closes on Escape', async () => {
    await render(between('[closeOnOutsidePress]="false"'), imports)
    await press(trigger())
    await userEvent.click(get('#blank'))
    await userEvent.click(get('#after'))
    get('#last').focus()
    await userEvent.keyboard('{Tab}')
    await frames(2)
    expect(shown()).toBe(true)
    await escape()
    expect(shown()).toBe(false)
  })
})

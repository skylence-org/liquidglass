import { signal } from '@angular/core'
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
  GlassMenu,
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
  type GlassMenuChange,
} from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { frames, loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const imports = [
  GlassButton,
  GlassMenu,
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
]
const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const trigger = (): HTMLElement => get('[aria-haspopup="menu"]')
const content = (): HTMLElement => get('[data-glass-popup]')
const shown = (): boolean => content().matches(':popover-open')
const focused = (): string | undefined => document.activeElement?.id
const checked = (id: string): string | null => get(id).getAttribute('aria-checked')
const press = async (element: HTMLElement): Promise<void> => {
  element.click()
  await frames(2)
}
const key = async (element: EventTarget, name: string): Promise<void> => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
  await frames(2)
}

/** A menu with these items in it, and these inputs on its root and on its content. */
const menu = (items: string, root = '', pane = ''): string => `<ng-container lgGlassMenu ${root}>
    <button lgGlassButton lgGlassMenuTrigger tier="css">Edit</button>
    <div lgGlassMenuContent tier="css" ${pane}>${items}</div>
  </ng-container>`
const edit = (root = '', pane = '', copy = ''): string =>
  menu(
    `<button lgGlassMenuItem id="copy" value="copy" ${copy}>Copy</button>
      <button lgGlassMenuItem id="off" disabled>Off</button>
      <button lgGlassMenuItem id="paste">Paste</button>`,
    root,
    pane,
  )

describe('GlassMenu', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await render(edit(), imports)
    expect(shown()).toBe(false)
    await press(trigger())
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(trigger().getAttribute('aria-controls')).toBe(content().id)
    expect(content().getAttribute('aria-labelledby')).toBe(trigger().id)
    expect(get('#copy').getAttribute('role')).toBe('menuitem')
    await key(document, 'Escape')
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('opens on its first item with ArrowDown, and on its last with ArrowUp', async () => {
    await render(edit(), imports)
    await key(trigger(), 'ArrowDown')
    expect(focused()).toBe('copy')
    await key(document, 'Escape')
    await key(trigger(), 'ArrowUp')
    expect(focused()).toBe('paste')
  })

  it('an item says it was chosen, then the menu closes with the reason close', async () => {
    const order: string[] = []
    const say = (...what: unknown[]): void => void order.push(what.join(' '))
    await render(
      edit(
        '(openChangeDetails)="say($event.open, $event.reason)"',
        '',
        `(itemSelect)="say('chose', $event.detail.value)"`,
      ),
      imports,
      { say },
    )
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['true trigger', 'chose copy', 'false close'])
  })

  it('stays open when the choice is prevented', async () => {
    await render(edit('', '', '(itemSelect)="$event.preventDefault()"'), imports)
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(true)
  })

  it('only asks when its owner keeps open, and follows what the owner answers', async () => {
    const open = signal(false)
    const asked = vi.fn<(change: GlassMenuChange) => void>()
    await render(edit('[open]="open()" (openChangeDetails)="asked($event)"'), imports, { open, asked })
    await press(trigger())
    expect(asked).toHaveBeenLastCalledWith({ open: true, reason: 'trigger' })
    expect(shown()).toBe(false)
    asked.mockImplementation((next) => {
      open.set(next.open)
    })
    await press(trigger())
    expect(shown()).toBe(true)
    asked.mockReset()
    await key(document, 'Escape')
    expect(asked).toHaveBeenLastCalledWith({ open: false, reason: 'escape' })
    expect(shown()).toBe(true)
  })

  it('keeps focus on the item that had it when its look changes while it is open', async () => {
    const tint = signal(0.5)
    const fixture = await render(edit('', '[tint]="tint()"'), imports, { tint })
    await key(trigger(), 'ArrowDown')
    get('#paste').focus()
    tint.set(0.7)
    await fixture.whenStable()
    expect(shown()).toBe(true)
    expect(focused()).toBe('paste')
    await key(document, 'Escape')
    expect(shown()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('is named by its trigger under an id of its own too, also when its glass is made again', async () => {
    const tint = signal(0.5)
    const fixture = await render(edit('', 'id="mine" [tint]="tint()"'), imports, { tint })
    expect([content().id, trigger().getAttribute('aria-controls')]).toEqual(['mine', 'mine'])
    tint.set(0.7)
    await fixture.whenStable()
    expect(content().style.getPropertyValue('--glass-card-tint')).toBe('70%')
    expect([content().id, trigger().getAttribute('aria-controls')]).toEqual(['mine', 'mine'])
  })

  it('opens against a trigger that was taken away and made again', async () => {
    const there = signal(true)
    const fixture = await render(
      `<ng-container lgGlassMenu>
        @if (there()) {
          <button lgGlassButton lgGlassMenuTrigger tier="css">Edit</button>
        }
        <div lgGlassMenuContent tier="css"><button lgGlassMenuItem>Copy</button></div>
      </ng-container>`,
      imports,
      { there },
    )
    there.set(false)
    await fixture.whenStable()
    there.set(true)
    await fixture.whenStable()
    await press(trigger())
    await Promise.all(document.getAnimations().map((animation) => animation.finished))
    expect(shown()).toBe(true)
    expect(content().getBoundingClientRect().top).toBeCloseTo(trigger().getBoundingClientRect().bottom + 8, 0)
  })

  it('takes its marks off as it is destroyed open', async () => {
    const there = signal(true)
    const fixture = await render(`@if (there()) {${edit('defaultOpen')}}`, imports, { there })
    expect(shown()).toBe(true)
    const was = content()
    expect(was.dataset['state']).toBe('open')
    there.set(false)
    await fixture.whenStable()
    expect(was.dataset['state']).toBeUndefined()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })
})

describe('GlassMenu: checkboxes, radios and submenus', () => {
  it('a checkbox flips on its own and keeps the menu open; data-close-on-select closes it', async () => {
    const told = vi.fn<(checked: boolean) => void>()
    await render(
      menu(
        `<button lgGlassMenuCheckboxItem id="stay" defaultChecked (checkedChange)="told($event)">Stays</button>
          <button lgGlassMenuCheckboxItem id="shut" data-close-on-select="">Shuts</button>`,
        'defaultOpen',
      ),
      imports,
      { told },
    )
    await press(get('#stay'))
    expect([checked('#stay'), shown()]).toEqual(['false', true])
    expect(told.mock.calls).toEqual([[false]])
    await press(get('#shut'))
    expect([checked('#shut'), shown()]).toEqual(['true', false])
  })

  it('a checkbox its owner keeps only asks, and follows its owner', async () => {
    const on = signal(false)
    const told = vi.fn<(checked: boolean) => void>()
    await render(
      menu(
        `<button lgGlassMenuCheckboxItem id="kept" [checked]="false" (checkedChange)="told($event)">Kept</button>
          <button lgGlassMenuCheckboxItem id="bound" [(checked)]="on">Bound</button>`,
        'defaultOpen',
      ),
      imports,
      { on, told },
    )
    await press(get('#kept'))
    expect(told.mock.calls).toEqual([[true]])
    expect(checked('#kept')).toBe('false')
    await press(get('#bound'))
    expect([on(), checked('#bound')]).toEqual([true, 'true'])
  })

  it('a prevented choice leaves a checkbox as it was', async () => {
    await render(
      menu(
        '<button lgGlassMenuCheckboxItem id="bold" (itemSelect)="$event.preventDefault()">Bold</button>',
        'defaultOpen',
      ),
      imports,
    )
    await press(get('#bold'))
    expect([checked('#bold'), shown()]).toEqual(['false', true])
  })

  it('a radio group chooses one value, its own or its owner’s', async () => {
    const value = signal<string | null>(null)
    const told = vi.fn<(value: string) => void>()
    const fixture = await render(
      menu(
        `<div lgGlassMenuRadioGroup [value]="value() ?? undefined" defaultValue="left" (valueChange)="told($event)">
          <button lgGlassMenuRadioItem id="left" value="left">Left</button>
          <button lgGlassMenuRadioItem id="right" value="right">Right</button>
        </div>`,
        'defaultOpen',
      ),
      imports,
      { value, told },
    )
    await press(get('#right'))
    expect([checked('#left'), checked('#right'), shown()]).toEqual(['false', 'true', true])
    expect(told.mock.calls).toEqual([['right']])
    value.set('left')
    await fixture.whenStable()
    await press(get('#right'))
    expect([checked('#left'), checked('#right')]).toEqual(['true', 'false'])
  })

  it('ArrowRight on a submenu row opens the submenu on its first item, ArrowLeft goes back', async () => {
    await render(
      menu(
        `<div lgGlassMenuSub>
          <button lgGlassMenuSubTrigger id="row">Share</button>
          <div lgGlassMenuSubContent id="sub"><button lgGlassMenuItem id="mail">Mail</button></div>
        </div>`,
        'defaultOpen',
      ),
      imports,
    )
    get('#row').focus()
    await key(get('#row'), 'ArrowRight')
    expect(get('#sub').matches(':popover-open')).toBe(true)
    expect(focused()).toBe('mail')
    await key(get('#mail'), 'ArrowLeft')
    expect(get('#sub').matches(':popover-open')).toBe(false)
    expect(focused()).toBe('row')
  })
})

const dropdownImports = [
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
]
const dropdown = (root = ''): string => `<ng-container lgGlassDropdownMenu ${root}>
    <button lgGlassButton lgGlassDropdownMenuTrigger tier="css">Options</button>
    <div lgGlassDropdownMenuContent tier="css"><button lgGlassDropdownMenuItem id="rename">Rename</button></div>
  </ng-container>`
/** Where the popup lies from its button, once it has opened: its middle to the button's, and its top to the button's bottom. */
const from = async (): Promise<{ across: number; down: number; below: number }> => {
  await frames(2)
  await Promise.all(
    content()
      .getAnimations()
      .map((animation) => animation.finished),
  )
  const [t, c] = [trigger().getBoundingClientRect(), content().getBoundingClientRect()]
  return {
    across: c.x + c.width / 2 - (t.x + t.width / 2),
    down: c.y + c.height / 2 - (t.y + t.height / 2),
    below: c.top - t.bottom,
  }
}

describe('GlassDropdownMenu', () => {
  it('is centred on its button and 12 px below it, or over it', async () => {
    const over = signal<'center' | null>(null)
    const fixture = await render(
      `<div style="padding:150px">${dropdown('defaultOpen [over]="over() ?? undefined"')}</div>`,
      dropdownImports,
      { over },
    )
    const beside = await from()
    expect(beside.across).toBeCloseTo(0, 0)
    expect(beside.below).toBeCloseTo(12, 0)
    over.set('center')
    await fixture.whenStable()
    const above = await from()
    expect(above.across).toBeCloseTo(0, 0)
    expect(above.down).toBeCloseTo(0, 0)
  })

  it('chooses an item and closes, focus back on the button', async () => {
    await render(dropdown(), dropdownImports)
    trigger().focus()
    await press(trigger())
    get('#rename').focus()
    await press(get('#rename'))
    expect(shown()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('opens from an item of a button group, and its rows keep their own look there', async () => {
    await render(
      `<div lgGlassButtonGroup tier="css">
        <ng-container lgGlassDropdownMenu defaultOpen>
          <button lgGlassButtonGroupItem lgGlassDropdownMenuTrigger aria-label="More">...</button>
          <div lgGlassDropdownMenuContent tier="css"><button lgGlassDropdownMenuItem id="read">Read</button></div>
        </ng-container>
      </div>`,
      dropdownImports,
    )
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-label')).toBe('More')
    expect(getComputedStyle(get('#read')).justifyContent).not.toBe('center')
  })
})

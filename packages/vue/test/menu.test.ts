import { h, shallowRef } from 'vue'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import {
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
  type GlassMenuSelectEvent,
} from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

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
const prevent = (event: Event): void => {
  event.preventDefault()
}
type Told = (open: boolean, details: GlassMenuChange) => void

/** A menu with these items in it. */
const menu = (items: () => unknown, root: Record<string, unknown> = {}, pane: Record<string, unknown> = {}) =>
  h(GlassMenu, root, () => [
    h(GlassMenuTrigger, { tier: 'css' }, () => 'Edit'),
    h(GlassMenuContent, { tier: 'css', ...pane }, items),
  ])
const edit = (root: Record<string, unknown> = {}, copy: Record<string, unknown> = {}, pane = {}) =>
  menu(
    () => [
      h(GlassMenuItem, { id: 'copy', value: 'copy', ...copy }, () => 'Copy'),
      h(GlassMenuItem, { id: 'off', disabled: true }, () => 'Off'),
      h(GlassMenuItem, { id: 'paste' }, () => 'Paste'),
    ],
    root,
    pane,
  )

describe('GlassMenu', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await mount(() => edit())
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
    await mount(() => edit())
    await key(trigger(), 'ArrowDown')
    expect(focused()).toBe('copy')
    await key(document, 'Escape')
    await key(trigger(), 'ArrowUp')
    expect(focused()).toBe('paste')
  })

  it('an item says it was chosen, then the menu closes with the reason close', async () => {
    const order: string[] = []
    const onOpenChange: Told = (open, { reason }) => {
      order.push(`${String(open)} ${reason}`)
    }
    const onSelect = (event: GlassMenuSelectEvent): void => {
      order.push(`chose ${event.detail.value}`)
    }
    await mount(() => edit({ onOpenChange }, { onSelect }))
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['true trigger', 'chose copy', 'false close'])
  })

  it('stays open when the choice is prevented', async () => {
    await mount(() => edit({}, { onSelect: prevent }))
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(true)
  })

  it('only asks when its owner keeps open, and takes v-model:open', async () => {
    const open = shallowRef(false)
    const asked = vi.fn<Told>()
    const answer = (next: boolean): void => {
      open.value = next
    }
    const model = shallowRef<Record<string, unknown>>({})
    await mount(() => edit({ open: open.value, onOpenChange: asked, ...model.value }))
    await press(trigger())
    expect(asked).toHaveBeenLastCalledWith(true, { reason: 'trigger' })
    expect(shown()).toBe(false)
    model.value = { 'onUpdate:open': answer }
    await frames(1)
    await press(trigger())
    expect(shown()).toBe(true)
    model.value = {}
    await frames(1)
    await key(document, 'Escape')
    expect(asked).toHaveBeenLastCalledWith(false, { reason: 'escape' })
    expect(shown()).toBe(true)
  })

  it('keeps focus on the item that had it when its look changes while it is open', async () => {
    const tint = shallowRef(0.5)
    await mount(() => edit({}, {}, { tint: tint.value }))
    await key(trigger(), 'ArrowDown')
    get('#paste').focus()
    tint.value = 0.7
    await frames(3)
    expect(shown()).toBe(true)
    expect(focused()).toBe('paste')
  })

  it('opens against a trigger that was taken away and mounted again', async () => {
    const triggers = shallowRef(['Edit'])
    await mount(() =>
      h(GlassMenu, () => [
        triggers.value.map((word) => h(GlassMenuTrigger, { key: word, tier: 'css' }, () => word)),
        h(GlassMenuContent, { tier: 'css' }, () => h(GlassMenuItem, () => 'Copy')),
      ]),
    )
    triggers.value = []
    await frames(2)
    triggers.value = ['Edit']
    await frames(2)
    await press(trigger())
    await Promise.all(document.getAnimations().map((animation) => animation.finished))
    expect(shown()).toBe(true)
    expect(content().getBoundingClientRect().top).toBeCloseTo(trigger().getBoundingClientRect().bottom + 8, 0)
  })

  it('takes its marks off as it is unmounted open', async () => {
    await mount(() => edit({ defaultOpen: true }))
    await frames(2)
    const was = content()
    expect(was.dataset['state']).toBe('open')
    unmount()
    expect(was.dataset['state']).toBeUndefined()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })
})

describe('GlassMenu: checkboxes, radios and submenus', () => {
  it('a checkbox flips on its own and keeps the menu open; data-close-on-select closes it', async () => {
    const told = vi.fn<(checked: boolean) => void>()
    await mount(() =>
      menu(
        () => [
          h(GlassMenuCheckboxItem, { id: 'stay', defaultChecked: true, onCheckedChange: told }, () => 'Stays'),
          h(GlassMenuCheckboxItem, { id: 'shut', 'data-close-on-select': '' }, () => 'Shuts'),
        ],
        { defaultOpen: true },
      ),
    )
    await frames(2)
    await press(get('#stay'))
    expect([checked('#stay'), shown()]).toEqual(['false', true])
    expect(told.mock.calls).toEqual([[false]])
    await press(get('#shut'))
    expect([checked('#shut'), shown()]).toEqual(['true', false])
  })

  it('a checkbox its owner keeps only asks, and takes v-model:checked', async () => {
    const on = shallowRef(false)
    const told = vi.fn<(checked: boolean) => void>()
    const answer = (next: boolean): void => {
      on.value = next
    }
    await mount(() =>
      menu(
        () => [
          h(GlassMenuCheckboxItem, { id: 'kept', checked: false, onCheckedChange: told }, () => 'Kept'),
          h(GlassMenuCheckboxItem, { id: 'bound', checked: on.value, 'onUpdate:checked': answer }, () => 'Bound'),
        ],
        { defaultOpen: true },
      ),
    )
    await frames(2)
    await press(get('#kept'))
    expect(told.mock.calls).toEqual([[true]])
    expect(checked('#kept')).toBe('false')
    await press(get('#bound'))
    expect([on.value, checked('#bound')]).toEqual([true, 'true'])
  })

  it('a prevented choice leaves a checkbox as it was', async () => {
    await mount(() =>
      menu(() => h(GlassMenuCheckboxItem, { id: 'bold', onSelect: prevent }, () => 'Bold'), { defaultOpen: true }),
    )
    await frames(2)
    await press(get('#bold'))
    expect([checked('#bold'), shown()]).toEqual(['false', true])
  })

  it('a radio group chooses one value, its own or its owner’s', async () => {
    const owned = shallowRef<{ value?: string }>({})
    const told = vi.fn<(value: string) => void>()
    await mount(() =>
      menu(
        () =>
          h(GlassMenuRadioGroup, { ...owned.value, defaultValue: 'left', onValueChange: told }, () => [
            h(GlassMenuRadioItem, { id: 'left', value: 'left' }, () => 'Left'),
            h(GlassMenuRadioItem, { id: 'right', value: 'right' }, () => 'Right'),
          ]),
        { defaultOpen: true },
      ),
    )
    await frames(2)
    await press(get('#right'))
    expect([checked('#left'), checked('#right'), shown()]).toEqual(['false', 'true', true])
    expect(told.mock.calls).toEqual([['right']])
    owned.value = { value: 'left' }
    await frames(2)
    await press(get('#right'))
    expect([checked('#left'), checked('#right')]).toEqual(['true', 'false'])
  })

  it('ArrowRight on a submenu row opens the submenu on its first item, ArrowLeft goes back', async () => {
    await mount(() =>
      menu(
        () =>
          h(GlassMenuSub, () => [
            h(GlassMenuSubTrigger, { id: 'row' }, () => 'Share'),
            h(GlassMenuSubContent, { id: 'sub' }, () => h(GlassMenuItem, { id: 'mail' }, () => 'Mail')),
          ]),
        { defaultOpen: true },
      ),
    )
    await frames(2)
    get('#row').focus()
    await key(get('#row'), 'ArrowRight')
    expect(get('#sub').matches(':popover-open')).toBe(true)
    expect(focused()).toBe('mail')
    await key(get('#mail'), 'ArrowLeft')
    expect(get('#sub').matches(':popover-open')).toBe(false)
    expect(focused()).toBe('row')
  })
})

const dropdown = (root: Record<string, unknown> = {}) =>
  h(GlassDropdownMenu, root, () => [
    h(GlassDropdownMenuTrigger, { tier: 'css' }, () => 'Options'),
    h(GlassDropdownMenuContent, { tier: 'css' }, () => h(GlassDropdownMenuItem, { id: 'rename' }, () => 'Rename')),
  ])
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
    const over = shallowRef<'center' | undefined>()
    await mount(() => h('div', { style: 'padding:150px' }, dropdown({ defaultOpen: true, over: over.value })))
    const beside = await from()
    expect(beside.across).toBeCloseTo(0, 0)
    expect(beside.below).toBeCloseTo(12, 0)
    over.value = 'center'
    await frames(2)
    const above = await from()
    expect(above.across).toBeCloseTo(0, 0)
    expect(above.down).toBeCloseTo(0, 0)
  })

  it('chooses an item and closes, focus back on the button', async () => {
    await mount(() => dropdown())
    trigger().focus()
    await press(trigger())
    get('#rename').focus()
    await press(get('#rename'))
    expect(shown()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('opens from an item of a button group, and its rows keep their own look there', async () => {
    await mount(() =>
      h(GlassButtonGroup, { tier: 'css' }, () =>
        h(GlassDropdownMenu, { defaultOpen: true }, () => [
          h(GlassDropdownMenuTrigger, { asChild: true }, () =>
            h(GlassButtonGroupItem, { 'aria-label': 'More' }, () => '...'),
          ),
          h(GlassDropdownMenuContent, { tier: 'css' }, () => h(GlassDropdownMenuItem, { id: 'read' }, () => 'Read')),
        ]),
      ),
    )
    await frames(2)
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-label')).toBe('More')
    expect(getComputedStyle(get('#read')).justifyContent).not.toBe('center')
  })
})

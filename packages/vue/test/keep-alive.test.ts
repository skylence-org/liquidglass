import { defineComponent, h, KeepAlive, shallowRef, type Component, type VNode } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import {
  Glass,
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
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
  GlassPopoverTitle,
  GlassPopoverTrigger,
  GlassSelect,
} from '../src/index.ts'
import { backdrop, cleanup, forget, frames, given, mount, must, styled } from './support.ts'

// A page that `KeepAlive` puts away is off the document and not unmounted. What was open on it lets go of the page that
// takes its place, and the trigger and the popup agree when it is back.
beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

type Props = Record<string, unknown>
const popups: Record<string, (props: Props) => VNode> = {
  dialog: (props) =>
    h(GlassDialog, props, () => [
      h(GlassDialogTrigger, { id: 't', tier: 'css' }, () => 'Open'),
      h(GlassDialogContent, { tier: 'css' }, () => h(GlassDialogTitle, () => 'Title')),
    ]),
  'dialog beside the page': (props) =>
    h(GlassDialog, { modal: false, ...props }, () => [
      h(GlassDialogTrigger, { id: 't', tier: 'css' }, () => 'Open'),
      h(GlassDialogContent, { tier: 'css' }, () => h(GlassDialogTitle, () => 'Title')),
    ]),
  popover: (props) =>
    h(GlassPopover, props, () => [
      h(GlassPopoverTrigger, { id: 't', tier: 'css' }, () => 'Open'),
      h(GlassPopoverContent, { tier: 'css' }, () => h(GlassPopoverTitle, () => 'Title')),
    ]),
  menu: (props) =>
    h(GlassMenu, props, () => [
      h(GlassMenuTrigger, { id: 't', tier: 'css' }, () => 'Open'),
      h(GlassMenuContent, { tier: 'css' }, () => h(GlassMenuItem, () => 'Copy')),
    ]),
  'dropdown menu': (props) =>
    h(GlassDropdownMenu, props, () => [
      h(GlassDropdownMenuTrigger, { id: 't', tier: 'css' }, () => 'Open'),
      h(GlassDropdownMenuContent, { tier: 'css' }, () => h(GlassDropdownMenuItem, () => 'Copy')),
    ]),
}
const select = (props: Props): VNode =>
  h(GlassSelect, { label: 'Role', tier: 'css', options: [{ value: 'admin', label: 'Admin' }], ...props })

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

const away = shallowRef(false)
beforeEach(() => {
  away.value = false
})
const go = async (gone: boolean): Promise<void> => {
  away.value = gone
  await frames(2)
}
const Other = defineComponent({ render: () => h('button', { type: 'button', id: 'other' }, 'Another page') })
/** What `render` draws is one page and `Other` the next, both kept. */
const pages = (render: () => VNode): Promise<HTMLElement> => {
  const One: Component = defineComponent({ render: () => h('section', [render()]) })
  return mount(() => h(KeepAlive, null, () => h(away.value ? Other : One)))
}

/** The page that took its place is its own: it scrolls, and Escape, a press and focus are nobody else's. */
async function expectLetGo(told: ReturnType<typeof vi.fn<(open: boolean) => void>>): Promise<void> {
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
  'an open %s that KeepAlive puts away',
  (_name, popup) => {
    it('lets go of the page, and is shut when it is back: one press opens it', async () => {
      const told = vi.fn<(open: boolean) => void>()
      await pages(() => popup({ onOpenChange: told }))
      await press()
      expect(state()).toEqual([true, 'true'])
      await go(true)
      expect(told.mock.calls.map(([open]) => open)).toEqual([true, false])
      await expectLetGo(told)
      await go(false)
      expect(state()).toEqual([false, 'false'])
      await press()
      expect(state()).toEqual([true, 'true'])
    })
  },
)

describe.each(Object.entries(popups))('an open %s that KeepAlive puts away', (_name, popup) => {
  it('tells its owner why it is shut', async () => {
    const told = vi.fn<(open: boolean) => void>()
    await pages(() => popup({ onOpenChange: told }))
    await press()
    await go(true)
    expect(told.mock.lastCall).toEqual([false, expect.objectContaining({ reason: 'hidden' })])
  })
})

describe.each(Object.entries(popups))('a %s its owner keeps open, that KeepAlive puts away', (_name, popup) => {
  it('lets go of the page, and is open when it is back', async () => {
    const told = vi.fn<(open: boolean) => void>()
    await pages(() => popup({ open: true, onOpenChange: told }))
    expect(state()).toEqual([true, 'true'])
    await go(true)
    expect(told.mock.calls).toEqual([])
    await expectLetGo(told)
    await go(false)
    expect(state()).toEqual([true, 'true'])
    expect(escape()).toBe(true)
    expect(told.mock.calls.map(([open]) => open)).toEqual([false])
  })
})

describe('Glass that KeepAlive puts away', () => {
  it.each([false, true])('stops drawing while it is away, and draws again when it is back (live: %s)', async (live) => {
    const page = backdrop()
    await pages(() => h(Glass, { id: 'g', live, backdrop: page, style: 'width:100px;height:40px' }, () => 'Hello'))
    await expect.poll(() => get('#g').dataset['glassTier']).toBe('webgl2')
    await go(true)
    forget()
    await frames(5)
    expect(given).toEqual({})
    await go(false)
    // (Still glass has kept its picture: it draws once something of it changes.)
    get('#g').style.width = '120px'
    await expect.poll(() => Object.keys(given).length).toBeGreaterThan(0)
    expect(get('#g').dataset['glassTier']).toBe('webgl2')
  })
})

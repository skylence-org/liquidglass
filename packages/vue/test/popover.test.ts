import { createApp, h, shallowRef } from 'vue'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  type GlassPopoverChange,
} from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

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
type Told = (open: boolean, details: GlassPopoverChange) => void

const popover = (root: Record<string, unknown> = {}, pane: Record<string, unknown> = {}, onHour?: (e: Event) => void) =>
  h(GlassPopover, root, () => [
    h(GlassPopoverTrigger, { tier: 'css' }, () => 'Remind me'),
    h(GlassPopoverContent, { tier: 'css', ...pane }, () => [
      h(GlassPopoverTitle, () => 'Remind me'),
      h(GlassPopoverClose, { id: 'hour', onClick: onHour }, () => 'In an hour'),
      h(GlassPopoverClose, { id: 'last' }, () => 'Tomorrow'),
    ]),
  ])
/** The popover between two controls of the page, to move focus and presses to. */
const between = (pane: Record<string, unknown> = {}) => [
  popover({}, pane),
  h('button', { type: 'button', id: 'after', style: 'position:fixed;bottom:20px;left:20px' }, 'after'),
  h('p', { id: 'blank', style: 'position:fixed;bottom:80px;left:20px;margin:0;padding:20px' }, 'nothing here'),
]

describe('GlassPopover', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await mount(() => popover())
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
    const told = vi.fn<Told>()
    await mount(() => popover({ defaultOpen: true, onOpenChange: told }))
    await frames(2)
    expect(shown()).toBe(true)
    await press(trigger())
    expect(shown()).toBe(false)
    expect(told.mock.calls).toEqual([[false, { reason: 'trigger' }]])
  })

  it('a close part runs its click, then closes', async () => {
    const order: string[] = []
    const told: Told = (open, { reason }) => {
      order.push(`${String(open)} ${reason}`)
    }
    await mount(() =>
      popover({ defaultOpen: true, onOpenChange: told }, {}, () => {
        order.push('hour')
      }),
    )
    await frames(2)
    await press(get('#hour'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['hour', 'false close'])
  })

  it('a close part whose click is prevented keeps it open', async () => {
    await mount(() =>
      popover({ defaultOpen: true }, {}, (event) => {
        event.preventDefault()
      }),
    )
    await frames(2)
    await press(get('#hour'))
    expect(shown()).toBe(true)
  })

  it('only asks when its owner keeps open: the owner opens and closes it', async () => {
    const open = shallowRef(false)
    const told = vi.fn<Told>()
    await mount(() => popover({ open: open.value, onOpenChange: told }))
    await press(trigger())
    expect(told).toHaveBeenLastCalledWith(true, { reason: 'trigger' })
    expect(shown()).toBe(false)
    open.value = true
    await frames(2)
    expect(shown()).toBe(true)
    await escape()
    expect(told).toHaveBeenLastCalledWith(false, { reason: 'escape' })
    expect(shown()).toBe(true)
    open.value = false
    await frames(2)
    expect(shown()).toBe(false)
  })

  it('takes v-model:open', async () => {
    const open = shallowRef(false)
    const answer = (next: boolean): void => {
      open.value = next
    }
    await mount(() => popover({ open: open.value, 'onUpdate:open': answer }))
    await press(trigger())
    expect([open.value, shown()]).toEqual([true, true])
    await escape()
    expect([open.value, shown()]).toEqual([false, false])
  })

  it('keeps focus on the control that had it, and stays open, when its look changes', async () => {
    const tint = shallowRef(0.5)
    await mount(() => popover({}, { tint: tint.value, style: 'margin:3px' }))
    await press(trigger())
    get('#last').focus()
    tint.value = 0.7
    await frames(3)
    expect(shown()).toBe(true)
    expect(document.activeElement).toBe(get('#last'))
    await escape()
    tint.value = 0.6
    await frames(3)
    expect([content().style.margin, content().style.position]).toEqual(['3px', ''])
  })

  it('puts the trigger on an element of yours with asChild: a press on it is the trigger, not outside', async () => {
    const told = vi.fn<(open: boolean) => void>()
    await mount(() =>
      h(GlassPopover, { 'onUpdate:open': told }, () => [
        h(GlassPopoverTrigger, { asChild: true }, () => h('button', { type: 'button', id: 'mine' }, 'mine')),
        h(GlassPopoverContent, { tier: 'css' }, () => h(GlassPopoverTitle, () => 'Title')),
      ]),
    )
    await press(get('#mine'))
    expect(shown()).toBe(true)
    expect(get('#mine').getAttribute('aria-expanded')).toBe('true')
    await press(get('#mine'))
    expect(shown()).toBe(false)
    expect(told.mock.calls).toEqual([[true], [false]])
  })

  it('takes its marks off as it is unmounted open', async () => {
    await mount(() => popover({ defaultOpen: true }))
    await frames(2)
    const was = content()
    expect(was.dataset['state']).toBe('open')
    unmount()
    expect(was.dataset['state']).toBeUndefined()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })

  it('says so when a part is outside a GlassPopover', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const lost = createApp(GlassPopoverContent)
    expect(() => lost.mount(document.createElement('div'))).toThrow('inside a GlassPopover')
    warned.mockRestore()
  })
})

describe('GlassPopover and the rest of the page', () => {
  it('closes when focus goes on, on a press outside, and when Tab leaves its last control', async () => {
    await mount(() => between())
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
    await mount(() => between({ closeOnOutsidePress: false }))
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

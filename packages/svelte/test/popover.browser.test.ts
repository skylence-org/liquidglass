import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { mount } from 'svelte'

import { GlassPopoverContent, type GlassPopoverChange } from '../src/index.ts'
import Popover from './fixtures/Popover.svelte'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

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
const show = async (props: Record<string, unknown> = {}): Promise<void> => {
  render(Popover, props)
  await frames(2)
}
const prevent = (event: Event): void => {
  event.preventDefault()
}

describe('GlassPopover', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await show()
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
    await show({ defaultOpen: true, onOpenChange: told })
    expect(shown()).toBe(true)
    await press(trigger())
    expect(shown()).toBe(false)
    expect(told.mock.calls).toEqual([[false, { reason: 'trigger' }]])
  })

  it('a close part runs its click, then closes, and one whose click is prevented keeps it open', async () => {
    const order: string[] = []
    const props = reactive<Record<string, unknown>>({
      defaultOpen: true,
      onOpenChange: (open: boolean, { reason }: GlassPopoverChange) => order.push(`${String(open)} ${reason}`),
      hour: { onclick: prevent },
    })
    await show(props)
    await press(get('#hour'))
    expect(shown()).toBe(true)
    props['hour'] = { onclick: () => order.push('hour') }
    await press(get('#hour'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['hour', 'false close'])
  })

  it('bound to a function that refuses, it only asks', async () => {
    const asked: boolean[] = []
    const state = reactive({ open: false })
    await show({
      get open() {
        return state.open
      },
      set open(next: boolean) {
        asked.push(next)
      },
    })
    await press(trigger())
    expect(shown()).toBe(false)
    state.open = true
    await frames(2)
    expect(shown()).toBe(true)
    await escape()
    expect(asked).toEqual([true, false])
    expect(shown()).toBe(true)
  })

  it('bound, it writes open and follows it', async () => {
    const props = reactive({ open: false })
    await show(props)
    await press(trigger())
    expect([props.open, shown()]).toEqual([true, true])
    await escape()
    expect([props.open, shown()]).toEqual([false, false])
    props.open = true
    await frames(2)
    expect(shown()).toBe(true)
  })

  it('keeps focus on the control that had it, and stays open, when its look changes', async () => {
    const props = reactive({ pane: { tint: 0.5, style: 'margin:3px' } })
    await show(props)
    await press(trigger())
    get('#last').focus()
    props.pane.tint = 0.7
    await frames(3)
    expect(shown()).toBe(true)
    expect(document.activeElement).toBe(get('#last'))
    await escape()
    props.pane.tint = 0.6
    await frames(3)
    expect([content().style.margin, content().style.position]).toEqual(['3px', ''])
  })

  it('opens from a button of yours: a press on it is the trigger, not outside', async () => {
    const told = vi.fn<Told>()
    await show({ own: true, onOpenChange: told })
    await press(get('#own'))
    expect(shown()).toBe(true)
    expect(get('#own').getAttribute('aria-expanded')).toBe('true')
    await userEvent.click(get('#own'))
    await frames(2)
    expect(shown()).toBe(false)
    expect(told.mock.calls.map(([open]) => open)).toEqual([true, false])
  })

  it('takes its marks off as it is unmounted open', async () => {
    await show({ defaultOpen: true })
    const was = content()
    expect(was.dataset['state']).toBe('open')
    await cleanup()
    expect(was.dataset['state']).toBeUndefined()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })

  it('says so when a part is outside a GlassPopover', () => {
    expect(() => mount(GlassPopoverContent, { target: document.createElement('div') })).toThrow('inside a GlassPopover')
  })
})

/** The popover, and two places on the page to go to. */
const between = async (pane: Record<string, unknown> = {}): Promise<void> => {
  await show({ pane })
  must(document.body.lastElementChild).insertAdjacentHTML(
    'beforeend',
    '<button type="button" id="after" style="position:fixed;bottom:20px;left:20px">after</button>' +
      '<p id="blank" style="position:fixed;bottom:80px;left:20px;margin:0;padding:20px">nothing here</p>',
  )
}

describe('GlassPopover and the rest of the page', () => {
  it('closes when focus goes on, on a press outside, and when Tab leaves its last control', async () => {
    await between()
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
    await between({ closeOnOutsidePress: false })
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

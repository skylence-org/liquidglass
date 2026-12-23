import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import type { GlassMenuChange, GlassMenuSelectEvent } from '../src/index.ts'
import Dropdown from './fixtures/Dropdown.svelte'
import Edit from './fixtures/Edit.svelte'
import Menu from './fixtures/Menu.svelte'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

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
const edit = async (props: Record<string, unknown> = {}): Promise<void> => {
  render(Edit, props)
  await frames(2)
}
/** A menu with every part in it, open. */
const menu = async (props: Record<string, unknown> = {}): Promise<void> => {
  render(Menu, Object.assign(props, { defaultOpen: true }))
  await frames(2)
}

describe('GlassMenu', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await edit()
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
    await edit()
    await key(trigger(), 'ArrowDown')
    expect(focused()).toBe('copy')
    await key(document, 'Escape')
    await key(trigger(), 'ArrowUp')
    expect(focused()).toBe('paste')
  })

  it('an item says it was chosen, then the menu closes with the reason close', async () => {
    const order: string[] = []
    await edit({
      onOpenChange: (open: boolean, { reason }: GlassMenuChange) => order.push(`${String(open)} ${reason}`),
      copy: { onSelect: (event: GlassMenuSelectEvent) => order.push(`chose ${event.detail.value}`) },
    })
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['true trigger', 'chose copy', 'false close'])
  })

  it('stays open when the choice is prevented', async () => {
    await edit({ copy: { onSelect: prevent } })
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(true)
  })

  it('bound to a function that refuses, it only asks', async () => {
    const asked: boolean[] = []
    const state = reactive({ open: false })
    await edit({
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
    await press(get('#copy'))
    expect(asked).toEqual([true, false])
    expect(shown()).toBe(true)
  })

  it('bound, it writes open and follows it', async () => {
    const props = reactive({ open: false })
    await edit(props)
    await press(trigger())
    expect([props.open, shown()]).toEqual([true, true])
    props.open = false
    await frames(2)
    expect(shown()).toBe(false)
  })

  it('keeps focus on the item that had it when its look changes while it is open', async () => {
    const props = reactive({ pane: { tint: 0.5 } })
    await edit(props)
    await key(trigger(), 'ArrowDown')
    get('#paste').focus()
    props.pane.tint = 0.7
    await frames(3)
    expect(shown()).toBe(true)
    expect(focused()).toBe('paste')
  })

  it('opens against a trigger that was taken away and mounted again', async () => {
    const props = reactive({ triggers: ['Edit'] })
    await edit(props)
    props.triggers = []
    await frames(2)
    props.triggers = ['Edit']
    await frames(2)
    await press(trigger())
    await Promise.all(document.getAnimations().map((animation) => animation.finished))
    expect(shown()).toBe(true)
    expect(content().getBoundingClientRect().top).toBeCloseTo(trigger().getBoundingClientRect().bottom + 8, 0)
  })

  it('takes its marks off as it is unmounted open', async () => {
    await edit({ defaultOpen: true })
    const was = content()
    expect(was.dataset['state']).toBe('open')
    await cleanup()
    expect(was.dataset['state']).toBeUndefined()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })
})

describe('GlassMenu: checkboxes, radios and submenus', () => {
  it('a checkbox flips on its own and keeps the menu open; data-close-on-select closes it', async () => {
    const told = vi.fn<(checked: boolean) => void>()
    const props = reactive<Record<string, unknown>>({ bold: { defaultChecked: true, onCheckedChange: told } })
    await menu(props)
    await press(get('#bold'))
    expect([checked('#bold'), shown()]).toEqual(['false', true])
    expect(told.mock.calls).toEqual([[false]])
    props['bold'] = { 'data-close-on-select': '' }
    await frames()
    await press(get('#bold'))
    expect([checked('#bold'), shown()]).toEqual(['true', false])
  })

  it('a checkbox bound writes its state and follows it; bound to a function that refuses, it only asks', async () => {
    const props = reactive<{ checked: boolean }>({ checked: false })
    await menu(props)
    await press(get('#bold'))
    expect([props.checked, checked('#bold')]).toEqual([true, 'true'])
    props.checked = false
    await frames()
    expect(checked('#bold')).toBe('false')
    await cleanup()
    const asked: boolean[] = []
    render(Menu, {
      defaultOpen: true,
      get checked() {
        return false
      },
      set checked(next: boolean) {
        asked.push(next)
      },
    })
    await frames(2)
    await press(get('#bold'))
    expect(asked).toEqual([true])
    expect(checked('#bold')).toBe('false')
  })

  it('a prevented choice leaves a checkbox as it was', async () => {
    await menu({ bold: { onSelect: prevent } })
    await press(get('#bold'))
    expect([checked('#bold'), shown()]).toEqual(['false', true])
  })

  it('a radio group chooses one value: its own, or the one it is bound to', async () => {
    const told = vi.fn<(value: string) => void>()
    await menu({ radios: { defaultValue: 'left', onValueChange: told } })
    await press(get('#right'))
    expect([checked('#left'), checked('#right'), shown()]).toEqual(['false', 'true', true])
    expect(told.mock.calls).toEqual([['right']])
    await cleanup()
    const props = reactive({ align: 'left' })
    await menu(props)
    await press(get('#right'))
    expect(props.align).toBe('right')
    props.align = 'left'
    await frames()
    expect([checked('#left'), checked('#right')]).toEqual(['true', 'false'])
  })

  it('ArrowRight on a submenu row opens the submenu on its first item, ArrowLeft goes back', async () => {
    await menu({ share: true })
    get('#row').focus()
    await key(get('#row'), 'ArrowRight')
    expect(get('#sub').matches(':popover-open')).toBe(true)
    expect(focused()).toBe('mail')
    await key(get('#mail'), 'ArrowLeft')
    expect(get('#sub').matches(':popover-open')).toBe(false)
    expect(focused()).toBe('row')
  })
})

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
    const props = reactive<{ defaultOpen: boolean; over?: 'center' | undefined }>({
      defaultOpen: true,
      over: undefined,
    })
    render(Dropdown, props).style.padding = '150px'
    const beside = await from()
    expect(beside.across).toBeCloseTo(0, 0)
    expect(beside.below).toBeCloseTo(12, 0)
    props.over = 'center'
    await frames(2)
    const above = await from()
    expect(above.across).toBeCloseTo(0, 0)
    expect(above.down).toBeCloseTo(0, 0)
  })

  it('chooses an item and closes, focus back on the button', async () => {
    render(Dropdown, {})
    await frames(2)
    trigger().focus()
    await press(trigger())
    get('#rename').focus()
    await press(get('#rename'))
    expect(shown()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('opens from an item of a button group, and its rows keep their own look there', async () => {
    render(Dropdown, { grouped: true, defaultOpen: true })
    await frames(2)
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-label')).toBe('More')
    expect(getComputedStyle(get('#rename')).justifyContent).not.toBe('center')
  })
})

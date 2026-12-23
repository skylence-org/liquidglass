import { createSignal, Show, type JSX } from 'solid-js'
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
  type GlassDropdownMenuProps,
  type GlassMenuChange,
  type GlassMenuItemProps,
  type GlassMenuProps,
} from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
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
const Menu = (props: GlassMenuProps & { tint?: number }): JSX.Element => (
  <GlassMenu {...props}>
    <GlassMenuTrigger tier="css">Edit</GlassMenuTrigger>
    <GlassMenuContent tier="css" tint={props.tint}>
      {props.children}
    </GlassMenuContent>
  </GlassMenu>
)
const Edit = (props: Omit<GlassMenuProps, 'children'> & { tint?: number; copy?: GlassMenuItemProps }): JSX.Element => (
  <Menu {...props}>
    <GlassMenuItem id="copy" value="copy" {...props.copy}>
      Copy
    </GlassMenuItem>
    <GlassMenuItem id="off" disabled>
      Off
    </GlassMenuItem>
    <GlassMenuItem id="paste">Paste</GlassMenuItem>
  </Menu>
)

describe('GlassMenu', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await mount(() => <Edit />)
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
    await mount(() => <Edit />)
    await key(trigger(), 'ArrowDown')
    expect(focused()).toBe('copy')
    await key(document, 'Escape')
    await key(trigger(), 'ArrowUp')
    expect(focused()).toBe('paste')
  })

  it('an item says it was chosen, then the menu closes with the reason close', async () => {
    const order: string[] = []
    await mount(() => (
      <Edit
        onOpenChange={(open, { reason }) => void order.push(`${String(open)} ${reason}`)}
        copy={{ onSelect: (event) => void order.push(`chose ${event.detail.value}`) }}
      />
    ))
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['true trigger', 'chose copy', 'false close'])
  })

  it('stays open when the choice is prevented', async () => {
    await mount(() => <Edit copy={{ onSelect: prevent }} />)
    await press(trigger())
    await press(get('#copy'))
    expect(shown()).toBe(true)
  })

  it('only asks when its owner keeps open, and follows what the owner answers', async () => {
    const [open, setOpen] = createSignal(false)
    const asked = vi.fn<Told>()
    await mount(() => <Edit open={open()} onOpenChange={asked} />)
    await press(trigger())
    expect(asked).toHaveBeenLastCalledWith(true, { reason: 'trigger' })
    expect(shown()).toBe(false)
    asked.mockImplementation((next) => {
      setOpen(next)
    })
    await press(trigger())
    expect(shown()).toBe(true)
    asked.mockReset()
    await key(document, 'Escape')
    expect(asked).toHaveBeenLastCalledWith(false, { reason: 'escape' })
    expect(shown()).toBe(true)
  })

  it('keeps focus on the item that had it when its look changes while it is open', async () => {
    const [tint, setTint] = createSignal(0.5)
    await mount(() => <Edit tint={tint()} />)
    await key(trigger(), 'ArrowDown')
    get('#paste').focus()
    setTint(0.7)
    expect(shown()).toBe(true)
    expect(focused()).toBe('paste')
  })

  it('opens against a trigger that was taken away and mounted again', async () => {
    const [there, setThere] = createSignal(true)
    await mount(() => (
      <GlassMenu>
        <Show when={there()}>
          <GlassMenuTrigger tier="css">Edit</GlassMenuTrigger>
        </Show>
        <GlassMenuContent tier="css">
          <GlassMenuItem>Copy</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>
    ))
    setThere(false)
    setThere(true)
    await press(trigger())
    await Promise.all(document.getAnimations().map((animation) => animation.finished))
    expect(shown()).toBe(true)
    expect(content().getBoundingClientRect().top).toBeCloseTo(trigger().getBoundingClientRect().bottom + 8, 0)
  })

  it('takes its marks off as it is unmounted open', async () => {
    await mount(() => <Edit defaultOpen />)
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
    await mount(() => (
      <Menu defaultOpen>
        <GlassMenuCheckboxItem id="stay" defaultChecked onCheckedChange={told}>
          Stays
        </GlassMenuCheckboxItem>
        <GlassMenuCheckboxItem id="shut" data-close-on-select="">
          Shuts
        </GlassMenuCheckboxItem>
      </Menu>
    ))
    await press(get('#stay'))
    expect([checked('#stay'), shown()]).toEqual(['false', true])
    expect(told.mock.calls).toEqual([[false]])
    await press(get('#shut'))
    expect([checked('#shut'), shown()]).toEqual(['true', false])
  })

  it('a checkbox its owner keeps only asks, and follows its owner', async () => {
    const [on, setOn] = createSignal(false)
    const told = vi.fn<(checked: boolean) => void>()
    await mount(() => (
      <Menu defaultOpen>
        <GlassMenuCheckboxItem id="kept" checked={false} onCheckedChange={told}>
          Kept
        </GlassMenuCheckboxItem>
        <GlassMenuCheckboxItem id="bound" checked={on()} onCheckedChange={(next) => void setOn(next)}>
          Bound
        </GlassMenuCheckboxItem>
      </Menu>
    ))
    await press(get('#kept'))
    expect(told.mock.calls).toEqual([[true]])
    expect(checked('#kept')).toBe('false')
    await press(get('#bound'))
    expect([on(), checked('#bound')]).toEqual([true, 'true'])
  })

  it('a prevented choice leaves a checkbox as it was', async () => {
    await mount(() => (
      <Menu defaultOpen>
        <GlassMenuCheckboxItem id="bold" onSelect={prevent}>
          Bold
        </GlassMenuCheckboxItem>
      </Menu>
    ))
    await press(get('#bold'))
    expect([checked('#bold'), shown()]).toEqual(['false', true])
  })

  it('a radio group chooses one value, its own or its owner’s', async () => {
    const [value, setValue] = createSignal<string>()
    const told = vi.fn<(value: string) => void>()
    await mount(() => (
      <Menu defaultOpen>
        <GlassMenuRadioGroup value={value()} defaultValue="left" onValueChange={told}>
          <GlassMenuRadioItem id="left" value="left">
            Left
          </GlassMenuRadioItem>
          <GlassMenuRadioItem id="right" value="right">
            Right
          </GlassMenuRadioItem>
        </GlassMenuRadioGroup>
      </Menu>
    ))
    await press(get('#right'))
    expect([checked('#left'), checked('#right'), shown()]).toEqual(['false', 'true', true])
    expect(told.mock.calls).toEqual([['right']])
    setValue('left')
    await press(get('#right'))
    expect([checked('#left'), checked('#right')]).toEqual(['true', 'false'])
  })

  it('ArrowRight on a submenu row opens the submenu on its first item, ArrowLeft goes back', async () => {
    await mount(() => (
      <Menu defaultOpen>
        <GlassMenuSub>
          <GlassMenuSubTrigger id="row">Share</GlassMenuSubTrigger>
          <GlassMenuSubContent id="sub">
            <GlassMenuItem id="mail">Mail</GlassMenuItem>
          </GlassMenuSubContent>
        </GlassMenuSub>
      </Menu>
    ))
    get('#row').focus()
    await key(get('#row'), 'ArrowRight')
    expect(get('#sub').matches(':popover-open')).toBe(true)
    expect(focused()).toBe('mail')
    await key(get('#mail'), 'ArrowLeft')
    expect(get('#sub').matches(':popover-open')).toBe(false)
    expect(focused()).toBe('row')
  })
})

const Dropdown = (props: Omit<GlassDropdownMenuProps, 'children'>): JSX.Element => (
  <GlassDropdownMenu {...props}>
    <GlassDropdownMenuTrigger tier="css">Options</GlassDropdownMenuTrigger>
    <GlassDropdownMenuContent tier="css">
      <GlassDropdownMenuItem id="rename">Rename</GlassDropdownMenuItem>
    </GlassDropdownMenuContent>
  </GlassDropdownMenu>
)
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
    const [over, setOver] = createSignal<'center'>()
    await mount(() => (
      <div style="padding:150px">
        <Dropdown defaultOpen over={over()} />
      </div>
    ))
    const beside = await from()
    expect(beside.across).toBeCloseTo(0, 0)
    expect(beside.below).toBeCloseTo(12, 0)
    setOver('center')
    const above = await from()
    expect(above.across).toBeCloseTo(0, 0)
    expect(above.down).toBeCloseTo(0, 0)
  })

  it('chooses an item and closes, focus back on the button', async () => {
    await mount(() => <Dropdown />)
    trigger().focus()
    await press(trigger())
    get('#rename').focus()
    await press(get('#rename'))
    expect(shown()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('opens from an item of a button group, and its rows keep their own look there', async () => {
    await mount(() => (
      <GlassButtonGroup tier="css">
        <GlassDropdownMenu defaultOpen>
          <GlassDropdownMenuTrigger as={GlassButtonGroupItem} aria-label="More">
            ...
          </GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent tier="css">
            <GlassDropdownMenuItem id="read">Read</GlassDropdownMenuItem>
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      </GlassButtonGroup>
    ))
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-label')).toBe('More')
    expect(getComputedStyle(get('#read')).justifyContent).not.toBe('center')
  })
})

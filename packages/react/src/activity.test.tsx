import { Activity, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import {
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
} from './index.ts'
import { frames } from './test-helpers.ts'

// An `<Activity>` that hides a page keeps its elements and its state, and takes its effects off.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

type Props = { open?: boolean; onOpenChange?: (open: boolean) => void }
const popups: Record<string, (props: Props) => ReactNode> = {
  dialog: (props) => (
    <GlassDialog {...props}>
      <GlassDialogTrigger id="t">Open</GlassDialogTrigger>
      <GlassDialogContent>
        <button type="button">In it</button>
      </GlassDialogContent>
    </GlassDialog>
  ),
  'dialog beside the page': (props) => (
    <GlassDialog modal={false} {...props}>
      <GlassDialogTrigger id="t">Open</GlassDialogTrigger>
      <GlassDialogContent>
        <button type="button">In it</button>
      </GlassDialogContent>
    </GlassDialog>
  ),
  popover: (props) => (
    <GlassPopover {...props}>
      <GlassPopoverTrigger id="t">Open</GlassPopoverTrigger>
      <GlassPopoverContent>
        <button type="button">In it</button>
      </GlassPopoverContent>
    </GlassPopover>
  ),
  menu: (props) => (
    <GlassMenu {...props}>
      <GlassMenuTrigger id="t">Open</GlassMenuTrigger>
      <GlassMenuContent>
        <GlassMenuItem>Copy</GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  ),
  'dropdown menu': (props) => (
    <GlassDropdownMenu {...props}>
      <GlassDropdownMenuTrigger id="t">Open</GlassDropdownMenuTrigger>
      <GlassDropdownMenuContent>
        <GlassDropdownMenuItem>Copy</GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  ),
}
const select = (props: Props): ReactNode => (
  <GlassSelect label="Role" options={[{ value: 'admin', label: 'Admin' }]} onOpenChange={props.onOpenChange} />
)

const get = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector)
  if (found === null) throw new Error(selector)
  return found
}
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

/** Shows the page with `popup` on it, or another in its place. */
async function show(popup: ReactNode, here: boolean): Promise<void> {
  if (root === null) {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  flushSync(() => {
    root?.render(
      <>
        <Activity mode={here ? 'visible' : 'hidden'}>
          <section>{popup}</section>
        </Activity>
        {here ? null : (
          <button type="button" id="other">
            Another page
          </button>
        )}
      </>,
    )
  })
  await frames(2)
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
  'an open %s that an Activity hides',
  (_name, popup) => {
    it('lets go of the page, and is shut when it is back: one press opens it', async () => {
      const told = vi.fn<(open: boolean) => void>()
      const page = popup({ onOpenChange: told })
      await show(page, true)
      await press()
      expect(state()).toEqual([true, 'true'])
      await show(page, false)
      await expectLetGo(told)
      await show(page, true)
      expect(state()).toEqual([false, 'false'])
      await press()
      expect(state()).toEqual([true, 'true'])
    })
  },
)

describe.each(Object.entries(popups))('a %s its owner keeps open, that an Activity hides', (_name, popup) => {
  it('lets go of the page, and is open when it is back', async () => {
    const told = vi.fn<(open: boolean) => void>()
    const page = popup({ open: true, onOpenChange: told })
    await show(page, true)
    expect(state()).toEqual([true, 'true'])
    await show(page, false)
    await expectLetGo(told)
    await show(page, true)
    expect(state()).toEqual([true, 'true'])
    expect(escape()).toBe(true)
    expect(told.mock.calls.map(([open]) => open)).toEqual([false])
  })
})

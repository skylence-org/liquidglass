import { useState, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassPopoverContent } from './popover-content.tsx'
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  type GlassPopoverChange,
} from './popover.tsx'
import { frames } from './test-helpers.ts'

// The material and the popup's look, as a page that imports glass.css has them.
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

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(node)
  })
  await frames()
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

const content = (): HTMLElement => {
  const found = document.querySelector<HTMLElement>('[data-glass-popup="popover"]')
  if (found === null) throw new Error('no popover')
  return found
}
const trigger = (): HTMLElement => {
  const found = document.querySelector<HTMLElement>('[aria-haspopup="dialog"]')
  if (found === null) throw new Error('no trigger')
  return found
}
const shown = (): boolean => content().matches(':popover-open')

function Menu(props: {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: GlassPopoverChange) => void
  onHour?: (event: MouseEvent<HTMLButtonElement>) => void
}): ReactNode {
  return (
    <GlassPopover {...props}>
      <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
      <GlassPopoverContent>
        <GlassPopoverTitle>Remind me</GlassPopoverTitle>
        <GlassPopoverDescription>Pick a time.</GlassPopoverDescription>
        <GlassPopoverClose id="hour" onClick={props.onHour}>
          In an hour
        </GlassPopoverClose>
      </GlassPopoverContent>
    </GlassPopover>
  )
}

/** The popover between two buttons of the page, to move focus and presses to. */
function Between(props: { closeOnOutsidePress?: boolean }): ReactNode {
  return (
    <>
      <button type="button" id="before">
        before
      </button>
      <GlassPopover>
        <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
        <GlassPopoverContent closeOnOutsidePress={props.closeOnOutsidePress}>
          <GlassPopoverTitle>Remind me</GlassPopoverTitle>
          <GlassPopoverClose id="first">First</GlassPopoverClose>
          <GlassPopoverClose id="last">Last</GlassPopoverClose>
        </GlassPopoverContent>
      </GlassPopover>
      {/* (Away from the popover, which lies under its trigger: a press here is a press outside.) */}
      <button type="button" id="after" style={{ position: 'fixed', bottom: 20, left: 20 }}>
        after
      </button>
      <p id="blank" style={{ position: 'fixed', bottom: 80, left: 20, margin: 0, padding: 20 }}>
        nothing here
      </p>
    </>
  )
}
const byId = (id: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`#${id}`)
  if (found === null) throw new Error(`no #${id}`)
  return found
}

async function openPinned(): Promise<void> {
  await render(<Between closeOnOutsidePress={false} />)
  trigger().click()
  await frames(2)
  expect(shown()).toBe(true)
}

function Tinted(props: { tint: number }): ReactNode {
  return (
    <GlassPopover>
      <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
      <GlassPopoverContent tint={props.tint}>
        <GlassPopoverTitle>Remind me</GlassPopoverTitle>
        <GlassPopoverClose id="first">First</GlassPopoverClose>
        <GlassPopoverClose id="last">Last</GlassPopoverClose>
      </GlassPopoverContent>
    </GlassPopover>
  )
}
describe('GlassPopover look change', () => {
  it('keeps focus on the control that had it when a look prop changes while it is open', async () => {
    await render(<Tinted tint={0.5} />)
    trigger().click()
    await frames(2)
    byId('last').focus()
    root?.render(<Tinted tint={0.7} />)
    await frames(3)
    expect(shown()).toBe(true)
    expect(document.activeElement).toBe(byId('last'))
  })

  it('moves focus nowhere meanwhile: neither the trigger nor the control hears it come or go', async () => {
    await render(<Tinted tint={0.5} />)
    // (It has focus, as a press gives it: there is something to send focus back to.)
    trigger().focus()
    trigger().click()
    await frames(2)
    byId('last').focus()
    const heard: string[] = []
    const hear = (event: FocusEvent): void => {
      heard.push(event.type)
    }
    document.addEventListener('focusin', hear)
    document.addEventListener('focusout', hear)
    root?.render(<Tinted tint={0.7} />)
    await frames(3)
    document.removeEventListener('focusin', hear)
    document.removeEventListener('focusout', hear)
    expect(heard).toEqual([])
    expect(document.activeElement).toBe(byId('last'))
  })
})

describe('GlassPopover keyboard order', () => {
  it('Shift+Tab from its first control lands on the trigger, as a native Tab order does', async () => {
    await render(<Between />)
    trigger().click()
    await frames(2)
    byId('first').focus()
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await frames(2)
    expect(document.activeElement).toBe(trigger())
  })

  it('Tab from its last control goes on to the next control of the page, and the popover closes', async () => {
    await render(<Between />)
    trigger().click()
    await frames(2)
    byId('last').focus()
    await userEvent.keyboard('{Tab}')
    await frames(2)
    expect(document.activeElement).toBe(byId('after'))
    expect(shown()).toBe(false)
  })
})

describe('GlassPopover closeOnOutsidePress={false}', () => {
  it('stays open when a press lands on the page, on nothing', async () => {
    await openPinned()
    await userEvent.click(byId('blank'))
    await frames(2)
    expect(shown()).toBe(true)
  })

  it('stays open when a press lands on another control of the page', async () => {
    await openPinned()
    await userEvent.click(byId('after'))
    await frames(2)
    expect(document.activeElement).toBe(byId('after'))
    expect(shown()).toBe(true)
  })

  it('stays open when focus goes to another control of the page', async () => {
    await openPinned()
    byId('after').focus()
    await frames(2)
    expect(document.activeElement).toBe(byId('after'))
    expect(shown()).toBe(true)
  })

  it('stays open when Tab leaves its last control, and when Shift+Tab leaves its first', async () => {
    await openPinned()
    byId('last').focus()
    await userEvent.keyboard('{Tab}')
    await frames(2)
    expect(shown()).toBe(true)
    byId('first').focus()
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await frames(2)
    expect(shown()).toBe(true)
  })

  it('still closes on Escape', async () => {
    await openPinned()
    byId('after').focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    expect(shown()).toBe(false)
  })
  it('leaves focus where the visitor took it when Escape closes it from the page (as a native popover does)', async () => {
    await render(<Between closeOnOutsidePress={false} />)
    // (A real press: the trigger has focus when it opens, as it does for a visitor.)
    await userEvent.click(trigger())
    await frames(2)
    expect(shown()).toBe(true)
    await userEvent.click(byId('after'))
    expect(document.activeElement).toBe(byId('after'))
    await userEvent.keyboard('{Escape}')
    await frames(2)
    expect(shown()).toBe(false)
    expect(document.activeElement).toBe(byId('after'))
    // With focus in it, Escape still sends focus back to the trigger.
    await userEvent.click(trigger())
    await frames(2)
    byId('first').focus()
    await userEvent.keyboard('{Escape}')
    await frames(2)
    expect(shown()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('closes on focus leaving, a press outside and Tab out when it is left alone (as the original does)', async () => {
    await render(<Between />)
    trigger().click()
    await frames(2)
    byId('after').focus()
    await frames(2)
    expect(shown()).toBe(false)
    trigger().click()
    await frames(2)
    expect(shown()).toBe(true)
    await userEvent.click(byId('blank'))
    await frames(2)
    expect(shown()).toBe(false)
  })
})

function Styled(props: { tint: number }): ReactNode {
  return (
    <GlassPopover>
      <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
      <GlassPopoverContent tint={props.tint} style={{ margin: '3px', minWidth: '123px' }}>
        <GlassPopoverTitle>Remind me</GlassPopoverTitle>
      </GlassPopoverContent>
    </GlassPopover>
  )
}
/** A popover whose title is another element after the owner presses the button. */
function Retitled(): ReactNode {
  const [which, setWhich] = useState('one')
  return (
    <>
      <button
        type="button"
        id="retitle"
        onClick={() => {
          setWhich('two')
        }}
      >
        retitle
      </button>
      <GlassPopover>
        <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
        <GlassPopoverContent>
          <GlassPopoverTitle key={which} id={`title-${which}`}>
            Title {which}
          </GlassPopoverTitle>
        </GlassPopoverContent>
      </GlassPopover>
    </>
  )
}

describe('GlassPopover', () => {
  it('names itself from the title it has each time it opens, not only the first', async () => {
    await render(<Retitled />)
    trigger().click()
    await frames(2)
    expect(content().getAttribute('aria-labelledby')).toBe('title-one')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    byId('retitle').click()
    await frames(2)
    trigger().click()
    await frames(2)
    expect(shown()).toBe(true)
    expect(content().getAttribute('aria-labelledby')).toBe('title-two')
  })

  it('leaves the inline style the page set on it when it is made again', async () => {
    await render(<Styled tint={0.5} />)
    // Made again with another tint, never shown: what the page set is still on it.
    root?.render(<Styled tint={0.6} />)
    await frames(3)
    expect(content().style.margin).toBe('3px')
    expect(content().style.minWidth).toBe('123px')
    // Shown and shut (the popover placed itself: position and offsets were its own meanwhile), then made again.
    trigger().click()
    await frames(2)
    expect(content().style.position).toBe('fixed')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    expect(shown()).toBe(false)
    root?.render(<Styled tint={0.7} />)
    await frames(3)
    expect(content().style.margin).toBe('3px')
    expect(content().style.minWidth).toBe('123px')
    expect(content().style.position).toBe('')
  })

  it('is rendered shut, opens on a press of the trigger and shuts on Escape (uncontrolled)', async () => {
    await render(<Menu />)
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    trigger().click()
    await frames(2)
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(trigger().getAttribute('aria-controls')).toBe(content().id)
    expect(content().getAttribute('aria-labelledby')).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('starts open with defaultOpen', async () => {
    await render(<Menu defaultOpen />)
    await frames(2)
    expect(shown()).toBe(true)
  })

  it('a second press of the trigger closes it: one press is one change, not a press outside and a click', async () => {
    const changes: [boolean, string][] = []
    await render(
      <Menu
        onOpenChange={(open, details) => {
          changes.push([open, details.reason])
        }}
      />,
    )
    trigger().click()
    await frames(2)
    trigger().click()
    await frames(2)
    expect(shown()).toBe(false)
    expect(changes).toEqual([
      [true, 'trigger'],
      [false, 'trigger'],
    ])
  })

  it('a close part runs its click, then closes', async () => {
    const order: string[] = []
    await render(
      <Menu
        defaultOpen
        onOpenChange={(open, details) => {
          order.push(`${String(open)} ${details.reason}`)
        }}
        onHour={() => {
          order.push('hour')
        }}
      />,
    )
    await frames(2)
    document.querySelector<HTMLElement>('#hour')?.click()
    await frames(2)
    expect(shown()).toBe(false)
    expect(order).toEqual(['hour', 'false close'])
  })

  it('a close part whose click is prevented keeps it open', async () => {
    await render(
      <Menu
        defaultOpen
        onHour={(event) => {
          event.preventDefault()
        }}
      />,
    )
    await frames(2)
    document.querySelector<HTMLElement>('#hour')?.click()
    await frames(2)
    expect(shown()).toBe(true)
  })

  it('is controlled by open: a visitor only asks, and the owner closes it', async () => {
    const asked: [boolean, string][] = []
    function Owner(): ReactNode {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button
            id="owner"
            type="button"
            onClick={() => {
              setOpen((was) => !was)
            }}
          >
            owner
          </button>
          <Menu
            open={open}
            onOpenChange={(next, details) => {
              asked.push([next, details.reason])
            }}
          />
        </>
      )
    }
    await render(<Owner />)
    // The trigger asks, and the owner does not answer.
    trigger().click()
    await frames(2)
    expect(asked).toEqual([[true, 'trigger']])
    expect(shown()).toBe(false)
    document.querySelector<HTMLElement>('#owner')?.click()
    await frames(2)
    expect(shown()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    // Asked to close, and the owner did not: it stays open.
    expect(asked.at(-1)).toEqual([false, 'escape'])
    expect(shown()).toBe(true)
    document.querySelector<HTMLElement>('#owner')?.click()
    await frames(2)
    expect(shown()).toBe(false)
  })

  it('puts the trigger on your own element with asChild, and a press on it is the trigger, not outside', async () => {
    const changes: boolean[] = []
    await render(
      <GlassPopover
        onOpenChange={(open) => {
          changes.push(open)
        }}
      >
        <GlassPopoverTrigger asChild>
          <button type="button" id="mine">
            mine
          </button>
        </GlassPopoverTrigger>
        <GlassPopoverContent>
          <GlassPopoverTitle>Title</GlassPopoverTitle>
        </GlassPopoverContent>
      </GlassPopover>,
    )
    const mine = document.querySelector<HTMLElement>('#mine')
    mine?.click()
    await frames(2)
    expect(shown()).toBe(true)
    expect(mine?.getAttribute('aria-expanded')).toBe('true')
    mine?.click()
    await frames(2)
    expect(shown()).toBe(false)
    expect(changes).toEqual([true, false])
  })

  it('renders on the server without touching the document', () => {
    const html = renderToString(<Menu />)
    expect(html).toContain('popover="manual"')
    expect(html).toContain('data-glass-popup="popover"')
    expect(html).toContain('aria-haspopup="dialog"')
  })

  it('takes its glass and listeners off when unmounted', async () => {
    await render(<Menu defaultOpen />)
    await frames(2)
    root?.unmount()
    root = null
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })
})

describe('GlassPopover trigger focus ring (#116, their #159)', () => {
  it('shows the keyboard its focus ring once the glass has drawn: an outline, which drawn glass does not hide', async () => {
    await render(
      <GlassPopover>
        <GlassPopoverTrigger material="tinted" style={{ backgroundColor: '#3b82f6', color: '#fff' }}>
          Remind me
        </GlassPopoverTrigger>
        <GlassPopoverContent>
          <GlassPopoverTitle>Remind me</GlassPopoverTitle>
        </GlassPopoverContent>
      </GlassPopover>,
    )
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
    await userEvent.keyboard('{Tab}')
    expect(trigger().matches(':focus-visible')).toBe(true)
    const s = getComputedStyle(trigger())
    expect([s.outlineStyle, s.outlineWidth, s.outlineColor]).toEqual(['solid', '2px', 'rgb(50, 145, 255)'])
  })
})

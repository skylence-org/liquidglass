import { useState, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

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

describe('GlassPopover', () => {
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

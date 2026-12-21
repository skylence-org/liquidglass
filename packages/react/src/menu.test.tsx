import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassMenuContent } from './menu-content.tsx'
import { GlassMenuCheckboxItem, GlassMenuItem, GlassMenuRadioGroup, GlassMenuRadioItem } from './menu-items.tsx'
import {
  GlassMenuLabel,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
} from './menu-parts.tsx'
import { GlassMenu, GlassMenuTrigger, type GlassMenuChange } from './menu.tsx'
import { frames } from './test-helpers.ts'

// The material and the menu's look, as a page that imports glass.css has them.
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

const get = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector)
  if (found === null) throw new Error(`nothing matches ${selector}`)
  return found
}
const trigger = (): HTMLElement => get('[aria-haspopup="menu"]')
const content = (): HTMLElement => get('[data-glass-popup]')
const shown = (): boolean => content().matches(':popover-open')
const key = (target: Element, name: string): void => {
  target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
}

function Edit(props: {
  open?: boolean
  onOpenChange?: (open: boolean, details: GlassMenuChange) => void
  onCopy?: (event: CustomEvent) => void
}): ReactNode {
  return (
    <GlassMenu {...props}>
      <GlassMenuTrigger>Edit</GlassMenuTrigger>
      <GlassMenuContent>
        <GlassMenuItem id="copy" value="copy" onSelect={props.onCopy}>
          Copy
        </GlassMenuItem>
        <GlassMenuItem id="off" disabled>
          Off
        </GlassMenuItem>
        <GlassMenuSeparator />
        <GlassMenuItem id="paste" destructive>
          Paste
        </GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  )
}

function Tinted(props: { tint: number }): ReactNode {
  return (
    <GlassMenu>
      <GlassMenuTrigger>Edit</GlassMenuTrigger>
      <GlassMenuContent tint={props.tint}>
        <GlassMenuItem id="copy">Copy</GlassMenuItem>
        <GlassMenuItem id="paste">Paste</GlassMenuItem>
      </GlassMenuContent>
    </GlassMenu>
  )
}

describe('GlassMenu', () => {
  it('keeps focus on the item that had it when a look prop changes while it is open', async () => {
    await render(<Tinted tint={0.5} />)
    key(trigger(), 'ArrowDown')
    await frames(2)
    get('#paste').focus()
    root?.render(<Tinted tint={0.7} />)
    await frames(3)
    expect(shown()).toBe(true)
    expect(document.activeElement?.id).toBe('paste')
  })

  it('is rendered shut, opens on a press of the trigger and shuts on Escape (uncontrolled)', async () => {
    await render(<Edit />)
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    trigger().click()
    await frames(2)
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(trigger().getAttribute('aria-controls')).toBe(content().id)
    expect(content().getAttribute('role')).toBe('menu')
    expect(get('#copy').getAttribute('role')).toBe('menuitem')
    expect(get('#off').getAttribute('aria-disabled')).toBe('true')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('is named by its trigger, unless it has a name of its own', async () => {
    await render(<Edit />)
    expect(trigger().id).not.toBe('')
    expect(content().getAttribute('aria-labelledby')).toBe(trigger().id)
    root?.unmount()
    host?.remove()
    await render(
      <GlassMenu>
        <GlassMenuTrigger>Edit</GlassMenuTrigger>
        <GlassMenuContent aria-label="Edit actions">
          <GlassMenuItem>Copy</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>,
    )
    expect(content().getAttribute('aria-label')).toBe('Edit actions')
    expect(content().hasAttribute('aria-labelledby')).toBe(false)
  })

  it('a checkbox or radio item with data-close-on-select closes the menu, and flips; one without stays open', async () => {
    const seen: string[] = []
    await render(
      <GlassMenu>
        <GlassMenuTrigger>View</GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuCheckboxItem
            id="stay"
            onCheckedChange={(checked) => {
              seen.push(`stay ${String(checked)}`)
            }}
          >
            Stays
          </GlassMenuCheckboxItem>
          <GlassMenuCheckboxItem
            id="shut"
            data-close-on-select=""
            onCheckedChange={(checked) => {
              seen.push(`shut ${String(checked)}`)
            }}
          >
            Shuts
          </GlassMenuCheckboxItem>
          <GlassMenuRadioGroup
            onValueChange={(value) => {
              seen.push(`radio ${value}`)
            }}
          >
            <GlassMenuRadioItem id="a" value="a" data-close-on-select="">
              A
            </GlassMenuRadioItem>
          </GlassMenuRadioGroup>
        </GlassMenuContent>
      </GlassMenu>,
    )
    const open = async (): Promise<void> => {
      trigger().click()
      await frames(2)
      expect(shown()).toBe(true)
    }
    await open()
    get('#stay').click()
    await frames(2)
    expect(shown()).toBe(true)
    expect(get('#stay').getAttribute('aria-checked')).toBe('true')
    get('#shut').click()
    await frames(2)
    expect(shown()).toBe(false)
    expect(get('#shut').getAttribute('aria-checked')).toBe('true')
    await open()
    get('#a').click()
    await frames(2)
    expect(shown()).toBe(false)
    expect(seen).toEqual(['stay true', 'shut true', 'radio a'])
  })

  it('ArrowDown on the trigger opens it with the first item focused, ArrowUp with the last', async () => {
    await render(<Edit />)
    key(trigger(), 'ArrowDown')
    await frames(2)
    expect(shown()).toBe(true)
    expect(document.activeElement?.id).toBe('copy')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    key(trigger(), 'ArrowUp')
    await frames(2)
    expect(document.activeElement?.id).toBe('paste')
  })

  it('an item says it was chosen, then the menu closes with the reason close', async () => {
    const order: string[] = []
    await render(
      <Edit
        onOpenChange={(open, details) => {
          order.push(`${String(open)} ${details.reason}`)
        }}
        onCopy={(event) => {
          order.push(`copy ${(event.detail as { value: string }).value}`)
        }}
      />,
    )
    trigger().click()
    await frames(2)
    get('#copy').click()
    await frames(2)
    expect(shown()).toBe(false)
    expect(order).toEqual(['true trigger', 'copy copy', 'false close'])
  })

  it('preventDefault in onSelect keeps the menu open', async () => {
    await render(
      <Edit
        onCopy={(event) => {
          event.preventDefault()
        }}
      />,
    )
    trigger().click()
    await frames(2)
    get('#copy').click()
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
          <Edit
            open={open}
            onOpenChange={(next, details) => {
              asked.push([next, details.reason])
            }}
          />
        </>
      )
    }
    await render(<Owner />)
    trigger().click()
    await frames(2)
    expect(asked).toEqual([[true, 'trigger']])
    expect(shown()).toBe(false)
    get('#owner').click()
    await frames(2)
    expect(shown()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    expect(asked.at(-1)).toEqual([false, 'escape'])
    expect(shown()).toBe(true)
    get('#owner').click()
    await frames(2)
    expect(shown()).toBe(false)
  })

  it('takes its glass and listeners off when unmounted', async () => {
    await render(<Edit open />)
    await frames(2)
    root?.unmount()
    root = null
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })

  it('renders on the server without touching the document', () => {
    const html = renderToString(<Edit />)
    expect(html).toContain('popover="manual"')
    expect(html).toContain('data-glass-popup="menu"')
    expect(html).toContain('aria-haspopup="menu"')
  })
})

/** A menu whose trigger a button takes away and brings back. */
function Toggled(): ReactNode {
  const [mounted, setMounted] = useState(true)
  return (
    <>
      <button
        id="toggle"
        type="button"
        onClick={() => {
          setMounted((was) => !was)
        }}
      >
        toggle
      </button>
      <GlassMenu>
        {mounted ? <GlassMenuTrigger className="small">Edit</GlassMenuTrigger> : null}
        <GlassMenuContent>
          <GlassMenuItem id="copy">Copy</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>
    </>
  )
}

describe('GlassMenu: triggers', () => {
  it('puts the trigger on your own element with asChild', async () => {
    await render(
      <GlassMenu>
        <GlassMenuTrigger asChild>
          <button type="button" id="mine">
            mine
          </button>
        </GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuItem id="copy">Copy</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>,
    )
    get('#mine').click()
    await frames(2)
    expect(shown()).toBe(true)
    expect(get('#mine').getAttribute('aria-expanded')).toBe('true')
    expect(get('#mine').getAttribute('aria-haspopup')).toBe('menu')
    key(get('#mine'), 'Escape')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await frames(2)
    expect(shown()).toBe(false)
  })

  it('opens against a trigger that was taken away and mounted again, and takes its class over the size', async () => {
    const style = document.createElement('style')
    style.textContent = '.small { height: 32px; padding: 0 8px; }'
    document.head.append(style)
    await render(<Toggled />)
    expect(trigger().getBoundingClientRect().height).toBe(32)
    get('#toggle').click()
    await frames(2)
    get('#toggle').click()
    await frames(2)
    trigger().click()
    await frames(2)
    await Promise.all(document.getAnimations().map((animation) => animation.finished))
    expect(shown()).toBe(true)
    expect(content().getBoundingClientRect().top).toBeCloseTo(trigger().getBoundingClientRect().bottom + 8, 0)
    style.remove()
  })
})

describe('GlassMenu: checkboxes, radios and submenus', () => {
  it('a checkbox flips on its own (uncontrolled) and keeps the menu open', async () => {
    const seen: boolean[] = []
    await render(
      <GlassMenu defaultOpen>
        <GlassMenuTrigger>View</GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuCheckboxItem
            id="bold"
            defaultChecked
            onCheckedChange={(checked) => {
              seen.push(checked)
            }}
          >
            Bold
          </GlassMenuCheckboxItem>
        </GlassMenuContent>
      </GlassMenu>,
    )
    await frames(2)
    expect(get('#bold').getAttribute('aria-checked')).toBe('true')
    get('#bold').click()
    await frames(2)
    expect(get('#bold').getAttribute('aria-checked')).toBe('false')
    expect(seen).toEqual([false])
    expect(shown()).toBe(true)
  })

  it('a controlled checkbox only asks: it flips when its owner says so', async () => {
    const seen: boolean[] = []
    function Owner(): ReactNode {
      const [checked, setChecked] = useState(false)
      return (
        <GlassMenu defaultOpen>
          <GlassMenuTrigger>View</GlassMenuTrigger>
          <GlassMenuContent>
            <GlassMenuCheckboxItem
              id="bold"
              checked={checked}
              onCheckedChange={(next) => {
                seen.push(next)
              }}
            >
              Bold
            </GlassMenuCheckboxItem>
            <GlassMenuItem
              id="flip"
              onSelect={(event) => {
                event.preventDefault()
                setChecked((was) => !was)
              }}
            >
              Flip
            </GlassMenuItem>
          </GlassMenuContent>
        </GlassMenu>
      )
    }
    await render(<Owner />)
    await frames(2)
    get('#bold').click()
    await frames(2)
    expect(seen).toEqual([true])
    expect(get('#bold').getAttribute('aria-checked')).toBe('false')
    get('#flip').click()
    await frames(2)
    expect(get('#bold').getAttribute('aria-checked')).toBe('true')
  })

  it('a radio group chooses one value, controlled or not', async () => {
    const seen: string[] = []
    await render(
      <GlassMenu defaultOpen>
        <GlassMenuTrigger>Align</GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuLabel>Align</GlassMenuLabel>
          <GlassMenuRadioGroup
            defaultValue="left"
            onValueChange={(value) => {
              seen.push(value)
            }}
          >
            <GlassMenuRadioItem id="left" value="left">
              Left
            </GlassMenuRadioItem>
            <GlassMenuRadioItem id="right" value="right">
              Right
            </GlassMenuRadioItem>
          </GlassMenuRadioGroup>
        </GlassMenuContent>
      </GlassMenu>,
    )
    await frames(2)
    expect(get('#left').getAttribute('aria-checked')).toBe('true')
    get('#right').click()
    await frames(2)
    expect(get('#left').getAttribute('aria-checked')).toBe('false')
    expect(get('#right').getAttribute('aria-checked')).toBe('true')
    expect(seen).toEqual(['right'])
    expect(shown()).toBe(true)
  })

  it('ArrowRight on a submenu row opens the submenu on its first item', async () => {
    await render(
      <GlassMenu defaultOpen>
        <GlassMenuTrigger>More</GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuItem id="first">First</GlassMenuItem>
          <GlassMenuSub>
            <GlassMenuSubTrigger id="row">Share</GlassMenuSubTrigger>
            <GlassMenuSubContent id="sub">
              <GlassMenuItem id="mail">Mail</GlassMenuItem>
            </GlassMenuSubContent>
          </GlassMenuSub>
        </GlassMenuContent>
      </GlassMenu>,
    )
    await frames(2)
    get('#row').focus()
    key(get('#row'), 'ArrowRight')
    await frames(2)
    expect(get('#sub').matches(':popover-open')).toBe(true)
    expect(document.activeElement?.id).toBe('mail')
    key(get('#mail'), 'ArrowLeft')
    await frames(2)
    expect(get('#sub').matches(':popover-open')).toBe(false)
    expect(document.activeElement?.id).toBe('row')
  })
})

describe('GlassMenu trigger focus ring (#116, their #159)', () => {
  it('shows the keyboard its focus ring once the glass has drawn: an outline, which drawn glass does not hide', async () => {
    await render(
      <GlassMenu>
        <GlassMenuTrigger material="tinted" style={{ backgroundColor: '#3b82f6', color: '#fff' }}>
          Edit
        </GlassMenuTrigger>
        <GlassMenuContent>
          <GlassMenuItem>Copy</GlassMenuItem>
        </GlassMenuContent>
      </GlassMenu>,
    )
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
    // The keyboard's focus (no pointer has touched the page), as a Tab brings it.
    trigger().focus()
    expect(trigger().matches(':focus-visible')).toBe(true)
    const s = getComputedStyle(trigger())
    expect([s.outlineStyle, s.outlineWidth, s.outlineColor]).toEqual(['solid', '2px', 'rgb(50, 145, 255)'])
  })
})

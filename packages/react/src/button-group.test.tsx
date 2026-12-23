import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassButtonGroupText,
} from './button-group.tsx'
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from './dropdown-menu.tsx'
import { frames } from './test-helpers.ts'

const STYLES = new URL('../../core/glass.css', import.meta.url).href

/** Loads glass.css into a document. */
async function styled(doc: Document): Promise<void> {
  const link = doc.createElement('link')
  link.rel = 'stylesheet'
  link.href = STYLES
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  doc.head.append(link)
  await loaded
}

beforeAll(async () => {
  await styled(document)
})

let root: Root | null = null
let host: HTMLElement | null = null

async function render(node: ReactNode): Promise<HTMLElement> {
  host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:100px;top:100px'
  document.body.append(host)
  const mounted = createRoot(host)
  root = mounted
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
  return host
}

afterEach(() => {
  root?.unmount()
  root = null
  host?.remove()
  host = null
})

const all = (selector: string): HTMLElement[] => [...(host?.querySelectorAll<HTMLElement>(selector) ?? [])]
const buttons = (): HTMLButtonElement[] => [...(host?.querySelectorAll('button') ?? [])]
const one = (selector: string): HTMLElement => {
  const found = host?.querySelector<HTMLElement>(selector)
  if (found === null || found === undefined) throw new Error(`no ${selector}`)
  return found
}
const item = (value: string): HTMLButtonElement => {
  const found = one(`button[value="${value}"]`)
  if (!(found instanceof HTMLButtonElement)) throw new TypeError('not a button')
  return found
}
const pressed = (): string[] => buttons().flatMap((b) => (b.getAttribute('aria-pressed') === 'true' ? [b.value] : []))
const checked = (): string[] => buttons().flatMap((b) => (b.getAttribute('aria-checked') === 'true' ? [b.value] : []))
const focused = (): string => document.activeElement?.getAttribute('value') ?? ''
const word = (): number => one('[data-glass-word]').getBoundingClientRect().width

function Row({ selection }: { selection?: 'none' | 'single' | 'multiple' }): ReactNode {
  return (
    <GlassButtonGroup tier="css" aria-label="Message" selection={selection} defaultValue={['b']}>
      <GlassButtonGroupItem value="a">Archive</GlassButtonGroupItem>
      <GlassButtonGroupItem value="b">Report</GlassButtonGroupItem>
      <GlassButtonGroupSeparator />
      <GlassButtonGroupText>3</GlassButtonGroupText>
      <GlassButtonGroupItem value="c">More</GlassButtonGroupItem>
    </GlassButtonGroup>
  )
}

/** The markup of a one-button group with this material, as a server renders it. */
const grouped = (material?: 'clear' | 'tinted'): string =>
  renderToString(
    <GlassButtonGroup material={material}>
      <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
    </GlassButtonGroup>,
  )

/** What a menu row looks like of what the group's item rules would change: alignment, type, width, cursor. */
const look = (row: HTMLElement): Record<string, string> => {
  const { justifyContent, fontSize, lineHeight, fontWeight, minWidth, cursor } = getComputedStyle(row)
  return { justifyContent, fontSize, lineHeight, fontWeight, minWidth, cursor }
}

/** A group its owner controls, which takes the change it is told of or not. */
function Owner({ accept }: { accept: boolean }): ReactNode {
  const [value, setValue] = useState<readonly string[]>(['a'])
  const take = (next: string[]): void => {
    setValue(accept ? next : value)
  }
  return (
    <GlassButtonGroup tier="css" selection="single" value={value} onValueChange={take}>
      <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
      <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
    </GlassButtonGroup>
  )
}

/** An owner that refuses every change, and a button outside the group that lets go of its value. */
function LetsGo(): ReactNode {
  const [value, setValue] = useState<readonly string[] | undefined>(['a'])
  const go = (): void => {
    setValue(undefined)
  }
  return (
    <>
      <button type="button" id="outside" onClick={go}>
        go
      </button>
      <GlassButtonGroup tier="css" selection="single" value={value}>
        <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
        <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
      </GlassButtonGroup>
    </>
  )
}

/** A controlled group and a button outside it that changes its value. */
function Outside(): ReactNode {
  const [value, setValue] = useState<readonly string[]>(['a'])
  const go = (): void => {
    setValue(['b'])
  }
  return (
    <>
      <button type="button" id="outside" onClick={go}>
        go
      </button>
      <GlassButtonGroup tier="css" selection="multiple" value={value}>
        <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
        <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
      </GlassButtonGroup>
    </>
  )
}

describe('GlassButtonGroup', () => {
  it('renders a toolbar of buttons on the server, with its first state and never a tier', () => {
    const html = renderToString(<Row selection="multiple" />)
    expect(html).toContain('data-glass-button-group=""')
    expect(html).toContain('role="toolbar"')
    expect(html).toContain('aria-orientation="horizontal"')
    expect(html).toContain('data-glass-size="md"')
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain('role="separator"')
    expect(html).not.toContain('data-glass-tier')
    expect(html).not.toContain('tabindex')
    expect(renderToString(<Row selection="single" />)).toContain('role="radiogroup"')
  })

  it('is tinted glass unless it asks for clear, and a frame of groups has no material', () => {
    expect(grouped()).toContain('data-glass-material="tinted"')
    expect(grouped('tinted')).toContain('data-glass-material="tinted"')
    expect(grouped('clear')).not.toContain('data-glass-material')
    const frame = renderToString(
      <GlassButtonGroup>
        <GlassButtonGroup>
          <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
        </GlassButtonGroup>
      </GlassButtonGroup>,
    )
    expect(frame.match(/data-glass-material/gu)).toHaveLength(1)
  })

  it("leaves the rows of a menu in it their own alignment and type, not an item's centred text", async () => {
    await render(
      <>
        <GlassButtonGroup tier="css" aria-label="Message">
          <GlassDropdownMenu defaultOpen>
            <GlassDropdownMenuTrigger asChild>
              <GlassButtonGroupItem aria-label="More">...</GlassButtonGroupItem>
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent>
              <GlassDropdownMenuItem id="read">Mark as read</GlassDropdownMenuItem>
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>
        </GlassButtonGroup>
        <GlassDropdownMenu defaultOpen>
          <GlassDropdownMenuTrigger>Outside</GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent>
            <GlassDropdownMenuItem id="alone">Mark as read</GlassDropdownMenuItem>
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      </>,
    )
    const [nested, alone] = [one('#read'), one('#alone')]
    // A row in the group's menu is the row of the same menu outside it: no centring, no item type.
    expect(look(nested)).toEqual(look(alone))
    expect(getComputedStyle(nested).justifyContent).not.toBe('center')
    // The text starts at the row's 14 px of padding, not in the middle of 11rem.
    const text = document.createRange()
    text.selectNodeContents(nested)
    expect(text.getBoundingClientRect().left - nested.getBoundingClientRect().left).toBeCloseTo(14, 0)
    // And an item of the group is still centred.
    expect(getComputedStyle(one('button[aria-label="More"]')).justifyContent).toBe('center')
  })
  it('keeps its own items centred when it sits in a menu: only a menu inside a group is left its rows', async () => {
    await render(
      <GlassDropdownMenu defaultOpen>
        <GlassDropdownMenuTrigger>Edit</GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent>
          <GlassButtonGroup tier="css" aria-label="Clipboard">
            <GlassButtonGroupItem value="cut">Cut</GlassButtonGroupItem>
          </GlassButtonGroup>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>,
    )
    const cut = one('[data-glass-button-group] button')
    expect(getComputedStyle(cut).justifyContent).toBe('center')
    expect(getComputedStyle(cut).cursor).toBe('pointer')
  })

  it('has one tab stop, and the arrow keys, Home and End move between the buttons, not the text', async () => {
    await render(<Row />)
    expect(buttons().map((b) => b.tabIndex)).toEqual([0, -1, -1])
    item('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('b')
    await userEvent.keyboard('{End}')
    expect(focused()).toBe('c')
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('a')
    await userEvent.keyboard('{ArrowLeft}')
    expect(focused()).toBe('c')
    await userEvent.keyboard('{Home}')
    expect(focused()).toBe('a')
    expect(buttons().map((b) => b.tabIndex)).toEqual([0, -1, -1])
  })

  it('stops at the ends with loop off, and a column answers the up and down keys', async () => {
    await render(
      <GlassButtonGroup tier="css" loop={false} orientation="vertical">
        <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
        <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
      </GlassButtonGroup>,
    )
    expect(one('[role="toolbar"]').getAttribute('aria-orientation')).toBe('vertical')
    item('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('a')
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toBe('b')
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toBe('b')
  })

  it('keeps its own choice with defaultValue: toggle buttons that add and take away', async () => {
    const changes = vi.fn<(value: string[]) => void>()
    await render(
      <GlassButtonGroup tier="css" selection="multiple" defaultValue={['b']} onValueChange={changes}>
        <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
        <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
      </GlassButtonGroup>,
    )
    expect(pressed()).toEqual(['b'])
    await userEvent.click(item('a'))
    expect(pressed()).toEqual(['a', 'b'])
    await userEvent.click(item('b'))
    expect(pressed()).toEqual(['a'])
    expect(changes.mock.calls).toEqual([[['b', 'a']], [['a']]])
  })

  it('is a radio group with selection single: a click and the arrow keys pick, and one stays picked', async () => {
    await render(<Row selection="single" />)
    expect(one('[role="radiogroup"]')).toBeTruthy()
    expect(checked()).toEqual(['b'])
    expect(item('b').tabIndex).toBe(0)
    await userEvent.click(item('a'))
    expect(checked()).toEqual(['a'])
    await userEvent.click(item('a'))
    expect(checked()).toEqual(['a'])
    await userEvent.keyboard('{ArrowRight}')
    expect(checked()).toEqual(['b'])
    expect(focused()).toBe('b')
  })

  it('shows what its owner says when controlled', async () => {
    await render(<Owner accept />)
    await userEvent.click(item('b'))
    expect(checked()).toEqual(['b'])
  })

  it('shows what its owner says when the owner refuses a change, not what the click did', async () => {
    await render(<Owner accept={false} />)
    await userEvent.click(item('b'))
    await frames(2)
    expect(checked()).toEqual(['a'])
    expect(item('b').dataset['state']).toBe('off')
  })

  it('keeps nothing of a change its owner refused, for when the owner lets go of it', async () => {
    await render(<LetsGo />)
    await userEvent.click(item('b'))
    await userEvent.click(one('#outside'))
    expect(checked()).toEqual([])
  })

  it('follows the value its owner changes from outside', async () => {
    await render(<Outside />)
    expect(pressed()).toEqual(['a'])
    await userEvent.click(one('#outside'))
    expect(pressed()).toEqual(['b'])
  })

  it('takes no click while disabled, and keeps its tab stop', async () => {
    const clicked = vi.fn<() => void>()
    await render(
      <GlassButtonGroup tier="css" disabled>
        <GlassButtonGroupItem value="a" onClick={clicked}>
          A
        </GlassButtonGroupItem>
        <GlassButtonGroupItem value="b" onClick={clicked}>
          B
        </GlassButtonGroupItem>
      </GlassButtonGroup>,
    )
    await expect.poll(() => item('a').getAttribute('aria-disabled')).toBe('true')
    item('a').focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('b')
    await userEvent.keyboard(' ')
    item('b').click()
    expect(clicked).not.toHaveBeenCalled()
  })

  it('has a body of glass only where it holds buttons: a group of groups is a frame with space between', async () => {
    await render(
      <GlassButtonGroup tier="css">
        <GlassButtonGroup>
          <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
        </GlassButtonGroup>
        <GlassButtonGroup>
          <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
        </GlassButtonGroup>
      </GlassButtonGroup>,
    )
    const groups = all('[data-glass-button-group]')
    expect(groups.map((g) => 'glass' in g.dataset)).toEqual([false, true, true])
    expect(groups.map((g) => g.getAttribute('role'))).toEqual(['toolbar', 'group', 'group'])
    item('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('b')
  })

  it('draws its body as button glass on the webgl2 tier, tinted and with no backdrop', async () => {
    await render(
      <GlassButtonGroup material="tinted" style={{ backgroundColor: '#3b82f6' }}>
        <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
      </GlassButtonGroup>,
    )
    await expect.poll(() => one('[data-glass-button-group]').dataset['glassTier']).toBe('webgl2')
    expect(one('[data-glass-button-group] > canvas')).toBeTruthy()
  })

  it('opens an icon into its word under the pointer, and gives the word as its label', async () => {
    await render(
      <GlassButtonGroup tier="css">
        <GlassButtonGroupItem value="a" reveal="Back">
          <svg width="16" height="16" />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
      </GlassButtonGroup>,
    )
    expect(item('a').getAttribute('aria-label')).toBe('Back')
    await expect.poll(word).toBe(0)
    expect(item('a').getBoundingClientRect().width).toBe(32)
    await userEvent.hover(item('a'))
    await expect.poll(word).toBeGreaterThan(20)
    await userEvent.unhover(item('a'))
    await expect.poll(word).toBe(0)
  })
})

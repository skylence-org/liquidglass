import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassTabPanel, GlassTabs, type GlassTabOption } from './tabs.tsx'
import { frames } from './test-helpers.ts'

const STYLES = new URL('../../core/glass.css', import.meta.url).href

beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = STYLES
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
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

/**
 * Takes the tabs off the page, and leaves the mouse where the clicks here put it no longer: the files after
 * this one run in the same page, so glass they draw under it would take a hover nobody made. It waits in the
 * page's top left corner, in the body's margin, where no test draws anything that answers the pointer.
 */
afterEach(async () => {
  root?.unmount()
  root = null
  host?.remove()
  host = null
  const corner = document.createElement('div')
  corner.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;z-index:2147483647'
  document.body.append(corner)
  await userEvent.hover(corner)
  corner.remove()
})

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`no ${what}`)
  return value
}

const OPTIONS: GlassTabOption[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]
const tab = (value: string): HTMLElement => {
  const found = host?.querySelector<HTMLElement>(`[role=tab][data-value="${value}"]`)
  if (found === null || found === undefined) throw new Error(`no tab ${value}`)
  return found
}
const selected = (): string | null =>
  host?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.dataset['value'] ?? null

function Options({ options }: { options: GlassTabOption[] }): ReactNode {
  return <GlassTabs aria-label="Range" tier="css" options={options} />
}

/** A page that owns the value, and refuses one of the tabs. */
function Page({ heard }: { heard: (value: string) => void }): ReactNode {
  const [value, setValue] = useState('day')
  return (
    <>
      <GlassTabs
        aria-label="Range"
        tier="css"
        options={OPTIONS}
        value={value}
        onValueChange={(next) => {
          heard(next)
          setValue(next === 'month' ? value : next)
        }}
      />
      <output>{value}</output>
    </>
  )
}

describe('GlassTabs', () => {
  it('renders the tab list, the tabs and their marks on the server too', () => {
    const html = renderToString(
      <GlassTabs aria-label="Range" options={OPTIONS} defaultValue="week" tier="css">
        <GlassTabPanel value="day">Days</GlassTabPanel>
        <GlassTabPanel value="week">Weeks</GlassTabPanel>
      </GlassTabs>,
    )
    const doc = new DOMParser().parseFromString(html, 'text/html')
    expect(doc.querySelector('[role=tablist]')).not.toBeNull()
    // Which way they lie is read on the page.
    expect(doc.querySelector('[aria-orientation], [data-orientation]')).toBeNull()
    expect(
      [...doc.querySelectorAll('[role=tab]')].map((t) => [t.getAttribute('aria-selected'), t.getAttribute('tabindex')]),
    ).toEqual([
      ['false', '-1'],
      ['true', '0'],
      ['false', '-1'],
    ])
    // Only the selected tab's panel is shown.
    expect([...doc.querySelectorAll('[role=tabpanel]')].map((p) => p.hasAttribute('hidden'))).toEqual([true, false])
  })

  it('selects the first tab that is not disabled by default, and marks panels', async () => {
    await render(
      <GlassTabs
        aria-label="Range"
        tier="css"
        options={[{ value: 'day', label: 'Day', disabled: true }, ...OPTIONS.slice(1)]}
      >
        <GlassTabPanel value="week">Weeks</GlassTabPanel>
        <GlassTabPanel value="month">Months</GlassTabPanel>
      </GlassTabs>,
    )
    expect(selected()).toBe('week')
    expect(tab('week').getAttribute('tabindex')).toBe('0')
    expect(tab('month').getAttribute('tabindex')).toBe('-1')
    const panel = host?.querySelector('[role=tabpanel]:not([hidden])')
    expect(panel?.textContent).toBe('Weeks')
    expect(panel?.getAttribute('aria-labelledby')).toBe(tab('week').id)
    expect(tab('week').getAttribute('aria-controls')).toBe(panel?.id)
  })

  it('uncontrolled: a click selects and calls onValueChange once; the panel follows', async () => {
    const heard = vi.fn<(value: string) => void>()
    await render(
      <GlassTabs aria-label="Range" tier="css" options={OPTIONS} onValueChange={heard}>
        <GlassTabPanel value="day">Days</GlassTabPanel>
        <GlassTabPanel value="month">Months</GlassTabPanel>
      </GlassTabs>,
    )
    await userEvent.click(tab('month'))
    await userEvent.unhover(tab('month'))
    expect(selected()).toBe('month')
    expect(heard).toHaveBeenCalledExactlyOnceWith('month')
    expect(host?.querySelector('[role=tabpanel]:not([hidden])')?.textContent).toBe('Months')
  })

  it('moves with the arrow keys, Home and End, and skips a disabled tab', async () => {
    await render(
      <GlassTabs
        aria-label="Range"
        tier="css"
        options={[OPTIONS[0]!, { ...OPTIONS[1]!, disabled: true }, OPTIONS[2]!]}
      />,
    )
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(selected()).toBe('month')
    expect(document.activeElement).toBe(tab('month'))
    await userEvent.keyboard('{Home}')
    expect(selected()).toBe('day')
  })

  it('manual activation: arrows move focus, Enter selects', async () => {
    await render(<GlassTabs aria-label="Range" tier="css" options={OPTIONS} activation="manual" />)
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(selected()).toBe('day')
    expect(document.activeElement).toBe(tab('week'))
    await userEvent.keyboard('{Enter}')
    expect(selected()).toBe('week')
  })

  it('controlled: a choice is reported and nothing moves until the value does', async () => {
    const heard = vi.fn<(value: string) => void>()
    await render(<Page heard={heard} />)
    await userEvent.click(tab('week'))
    expect(selected()).toBe('week')
    await userEvent.click(tab('month'))
    await userEvent.unhover(tab('month'))
    expect(heard.mock.calls).toEqual([['week'], ['month']])
    // The page refused it: the tabs did not move.
    expect(selected()).toBe('week')
    expect(host?.querySelector('output')?.textContent).toBe('week')
  })

  it('controlled: a value that changes moves the selection, without onValueChange', async () => {
    const heard = vi.fn<(value: string) => void>()
    const view = (value: string): ReactNode => (
      <GlassTabs aria-label="Range" tier="css" options={OPTIONS} value={value} onValueChange={heard} />
    )
    await render(view('day'))
    root?.render(view('month'))
    await frames(2)
    expect(selected()).toBe('month')
    expect(heard).not.toHaveBeenCalled()
  })

  it('null selects none, and the first tab is the one tab stop', async () => {
    await render(<GlassTabs aria-label="Range" tier="css" options={OPTIONS} value={null} />)
    expect(selected()).toBeNull()
    expect(tab('day').getAttribute('tabindex')).toBe('0')
    expect(tab('week').getAttribute('tabindex')).toBe('-1')
  })

  it('submits the value under name with a form', async () => {
    await render(
      <form>
        <GlassTabs aria-label="Range" tier="css" options={OPTIONS} defaultValue="week" name="range" />
      </form>,
    )
    const form = must(host?.querySelector('form'), 'form')
    expect(new FormData(form).get('range')).toBe('week')
    await userEvent.click(tab('month'))
    await userEvent.unhover(tab('month'))
    expect(new FormData(form).get('range')).toBe('month')
  })

  it('stays the tab list of its own after it re-renders with other options', async () => {
    await render(<Options options={OPTIONS} />)
    root?.render(<Options options={[...OPTIONS, { value: 'year', label: 'Year' }]} />)
    await frames(2)
    expect(tab('year').getAttribute('tabindex')).toBe('-1')
    tab('day').focus()
    await userEvent.keyboard('{End}')
    expect(selected()).toBe('year')
  })

  it('a column is vertical by itself: the keys and the attribute, and the markup says neither', async () => {
    await render(<GlassTabs aria-label="Range" tier="css" options={OPTIONS} style={{ flexDirection: 'column' }} />)
    const list = must(host?.querySelector<HTMLElement>('[role=tablist]'), 'tab list')
    expect(list.getAttribute('aria-orientation')).toBe('vertical')
    // (glass.css lays a list of this mark out as a column: the tabs would never turn back.)
    expect(Object.hasOwn(list.dataset, 'orientation')).toBe(false)
    tab('day').focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(selected()).toBe('week')
  })

  it('a panel outside tabs is an error, said plainly', () => {
    expect(() => renderToString(<GlassTabPanel value="day">x</GlassTabPanel>)).toThrow('inside a GlassTabs')
  })
})

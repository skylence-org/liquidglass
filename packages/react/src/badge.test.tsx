import { type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import { cdp } from 'vite-plus/test/browser'

import { GlassBadge } from './badge.tsx'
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

/** Renders into a host; again into the same one (an update) when there is one. */
async function render(node: ReactNode): Promise<HTMLElement> {
  if (host === null || root === null) {
    host = document.createElement('div')
    host.style.cssText = 'position:absolute;left:100px;top:100px'
    document.body.append(host)
    root = createRoot(host)
  }
  const mounted = root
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

const badge = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-badge]')
  if (found === null || found === undefined) throw new Error('no badge')
  return found
}
const text = (): string | null => badge().querySelector('[data-glass-badge-text]')?.textContent ?? null
/** The texts in the badge that assistive technology reads: its parts for the eye are hidden from it. */
const read = (): (string | null)[] =>
  [...badge().children].filter((part) => part.getAttribute('aria-hidden') !== 'true').map((part) => part.textContent)
/** The picture the badge paints for its glass. */
const picture = (): HTMLCanvasElement => {
  const found = badge().querySelector<HTMLCanvasElement>('[data-glass-badge-picture]')
  if (found === null) throw new Error('no picture')
  return found
}

type AxNode = { ignored?: boolean; role?: { value?: string }; name?: { value?: string } }
type FrameTree = { frame: { id: string }; childFrames?: FrameTree[] }
type Session = { send: (method: string, params?: object) => Promise<unknown> }

const frameIds = (tree: FrameTree): string[] => [tree.frame.id, ...(tree.childFrames ?? []).flatMap((c) => frameIds(c))]

/** The text Chromium's accessibility tree has for the page (every frame): what a screen reader would read. */
async function readAloud(): Promise<string[]> {
  const session = cdp() as unknown as Session
  await session.send('Accessibility.enable')
  const { frameTree } = (await session.send('Page.getFrameTree')) as { frameTree: FrameTree }
  const trees = await Promise.all(
    frameIds(frameTree).map((frameId) => session.send('Accessibility.getFullAXTree', { frameId })),
  )
  return (trees as { nodes: AxNode[] }[])
    .flatMap(({ nodes }) => nodes)
    .filter((n) => n.ignored !== true && n.role?.value === 'StaticText')
    .map((n) => n.name?.value ?? '')
    .filter((name) => name.trim() !== '')
}

// The tests that do not look at the glass draw none (tier="css"), so the WebGL of the browser
// project's other files is not slowed by them.
describe('GlassBadge', () => {
  it('renders its text and its attributes on the server, and never a tier', () => {
    const html = renderToString(<GlassBadge count={120} announce aria-label="120 unread" />)
    expect(html).toContain('data-glass-badge=""')
    expect(html).toContain('data-glass-badge-variant="count"')
    expect(html).toContain('<span data-glass-badge-text="">99+</span>')
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-label="120 unread"')
    expect(html).not.toContain('data-glass-tier')
  })

  it('renders a hidden count at zero where asked, a dot as hidden from assistive technology, a child as the label', () => {
    expect(renderToString(<GlassBadge count={0} hideZero />)).toContain(' hidden=""')
    expect(renderToString(<GlassBadge count={0} />)).not.toContain(' hidden')
    expect(renderToString(<GlassBadge />)).toContain('aria-hidden="true"')
    const label = renderToString(<GlassBadge>New</GlassBadge>)
    expect(label).toContain('data-glass-badge-variant="label"')
    expect(label).toContain('>New</span>')
    expect(label).not.toContain('aria-hidden')
  })

  it('draws its glass on the webgl2 tier once it can, in a canvas over the badge', async () => {
    await render(<GlassBadge>New</GlassBadge>)
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    expect(badge().querySelector('canvas[data-glass-canvas]')).not.toBeNull()
    const b = badge().getBoundingClientRect()
    expect([b.width, b.height]).toEqual([64, 22])
  })

  it('shows a count whole and "99+" over the most, and follows it as it changes, in the same glass', async () => {
    await render(<GlassBadge count={120} tier="css" />)
    expect(text()).toBe('99+')
    const before = badge()
    await render(<GlassBadge count={7} tier="css" />)
    expect(badge()).toBe(before)
    expect(text()).toBe('7')
    await render(<GlassBadge count={12} max={9} tier="css" />)
    expect(text()).toBe('9+')
  })

  it('keeps the same glass through a change of count, and makes another for another tier', async () => {
    await render(<GlassBadge count={1} />)
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    const canvas = badge().querySelector('canvas[data-glass-canvas]')
    await render(<GlassBadge count={2} />)
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBe(canvas)
    await render(<GlassBadge count={2} tier="css" />)
    await expect.poll(() => badge().dataset['glassTier']).toBe('css')
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBeNull()
  })

  it('is hidden at zero and back with a count, role and name following the props', async () => {
    await render(<GlassBadge count={0} hideZero tier="css" />)
    expect(badge().hidden).toBe(true)
    await render(<GlassBadge count={3} hideZero announce aria-label="3 unread" tier="css" />)
    expect(badge().hidden).toBe(false)
    expect(badge().getAttribute('role')).toBe('status')
    expect(badge().getAttribute('aria-label')).toBe('3 unread')
    await render(<GlassBadge count={3} hideZero tier="css" />)
    expect(badge().getAttribute('role')).toBeNull()
    expect(badge().getAttribute('aria-label')).toBeNull()
  })

  it('shows the label as a CSS marquee on the css tier, in its colour', async () => {
    await render(
      <GlassBadge tier="css" color="#ff0000">
        New
      </GlassBadge>,
    )
    expect(badge().querySelectorAll('[data-glass-badge-unit]')).toHaveLength(4)
    expect(getComputedStyle(badge()).backgroundColor).toBe('rgb(255, 0, 0)')
  })

  it('passes the rest to the span, and its ref, class and style', async () => {
    let held: HTMLSpanElement | null = null
    await render(
      <GlassBadge
        tier="css"
        count={1}
        id="unread"
        data-extra="yes"
        className="mine"
        style={{ marginLeft: 4 }}
        ref={(node) => {
          held = node
        }}
      />,
    )
    expect(held).toBe(badge())
    expect(badge().id).toBe('unread')
    expect(badge().dataset['extra']).toBe('yes')
    expect(badge().classList.contains('mine')).toBe(true)
    expect(badge().style.marginLeft).toBe('4px')
  })

  it('starts to flow when a still badge is given a label', async () => {
    await render(<GlassBadge count={3} />)
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    await render(<GlassBadge>New</GlassBadge>)
    const first = picture().toDataURL()
    await frames(10)
    expect(picture().toDataURL()).not.toBe(first)
  })

  it('is read once by a screen reader as the glass draws, not once for each copy of its marquee', async () => {
    await render(<GlassBadge>New arrivals</GlassBadge>)
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    expect((await readAloud()).filter((t) => t.includes('New arrivals'))).toEqual(['New arrivals'])
  })

  it('is read once on the css tier as well', async () => {
    await render(<GlassBadge tier="css">New arrivals</GlassBadge>)
    expect((await readAloud()).filter((t) => t.includes('New arrivals'))).toEqual(['New arrivals'])
  })

  it('has one text still when its tier changes, and that text follows the label', async () => {
    await render(<GlassBadge tier="css">New</GlassBadge>)
    await render(<GlassBadge tier="webgl2">New</GlassBadge>)
    expect(read()).toEqual(['New'])
    await render(<GlassBadge tier="css">Updated</GlassBadge>)
    expect(read()).toEqual(['Updated'])
  })

  it('takes its glass and parts off when it unmounts', async () => {
    await render(<GlassBadge>New</GlassBadge>)
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    root?.unmount()
    root = null
    expect(host?.innerHTML).toBe('')
    expect(document.querySelectorAll('[data-glass-badge-picture]')).toHaveLength(0)
  })
})

import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vite-plus/test'

import { GlassButtonGroup, GlassButtonGroupItem } from './button-group.tsx'
import { GlassPopoverContent } from './popover-content.tsx'
import { GlassPopover, GlassPopoverClose, GlassPopoverTitle, GlassPopoverTrigger } from './popover.tsx'
import { byHand, frames, skipDraws } from './test-helpers.ts'

beforeAll(async () => {
  skipDraws()
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve) => {
    link.addEventListener('load', resolve)
  })
  document.head.append(link)
  await loaded
})

let root: Root
let host: HTMLElement
let scene: HTMLCanvasElement
beforeEach(() => {
  host = document.createElement('div')
  scene = document.createElement('canvas')
  scene.width = 300
  scene.height = 200
  scene.style.cssText = 'position:absolute;left:0;top:0;width:300px;height:200px'
  const ctx = scene.getContext('2d')!
  ctx.fillStyle = '#00ff00'
  ctx.fillRect(0, 0, 300, 200)
  document.body.append(scene, host)
  root = createRoot(host)
})
afterEach(() => {
  root.unmount()
  host.remove()
  scene.remove()
})

const get = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!
const place = { position: 'absolute', left: 20, top: 20, width: 120, height: 40 } as const
const show = (node: ReactNode): void => {
  flushSync(() => {
    root.render(node)
  })
}
const render = async (node: ReactNode): Promise<void> => {
  show(node)
  await frames()
}
/** The glass `selector` names has drawn: from here on the frames are the test's. */
const drawn = async (selector: string): Promise<ReturnType<typeof byHand>> => {
  await expect.poll(() => get(selector).dataset['glassTier']).toBe('webgl2')
  // (A frame the page has been asked for already is its own: it runs first.)
  const own = frames()
  const hand = byHand()
  await own
  return hand
}
const growing = (): boolean => 'glassGrowing' in get('[data-glass-popup]').dataset
const covered = (selector: string): boolean => 'glassCovered' in get(selector).dataset

const rows = (
  <GlassPopoverContent over="center">
    <GlassPopoverTitle>Edit</GlassPopoverTitle>
    <GlassPopoverClose>Close</GlassPopoverClose>
  </GlassPopoverContent>
)
/** A popover, its trigger made anew for each id. */
const popover = (id: string): ReactNode => (
  <GlassPopover>
    <GlassPopoverTrigger key={id} id={id} backdrop={scene} style={place}>
      Edit
    </GlassPopoverTrigger>
    {rows}
  </GlassPopover>
)
/** A popover out of an item of a group, which its owner keeps open. */
const grouped = (open: boolean): ReactNode => (
  <GlassButtonGroup id="g" backdrop={scene} style={{ position: 'absolute', left: 20, top: 20 }}>
    <GlassButtonGroupItem>Cut</GlassButtonGroupItem>
    <GlassPopover open={open}>
      <GlassPopoverTrigger asChild>
        <GlassButtonGroupItem>More</GlassButtonGroupItem>
      </GlassPopoverTrigger>
      {rows}
    </GlassPopover>
  </GlassButtonGroup>
)

describe('GlassPopover over a button with drawn glass', () => {
  it("is the button's glass, opened, and the button again once it is shut", async () => {
    await render(popover('b'))
    const hand = await drawn('#b')
    get('#b').click()
    await expect.poll(growing).toBe(true)
    expect(covered('#b')).toBe(false)
    hand.step()
    expect(growing()).toBe(false)
    expect(get('[data-glass-popup]').dataset['glassTier']).toBe('webgl2')
    expect(covered('#b')).toBe(true)
    get('#b').click()
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#b')).toBe(false)
    await expect.poll(() => getComputedStyle(get('[data-glass-popup]')).display).toBe('none')
  })

  it('comes out of the whole group from an item of it, opened by its owner', async () => {
    await render(grouped(false))
    const hand = await drawn('#g')
    show(grouped(true))
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(true)
    show(grouped(false))
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(false)
  })

  it('comes out of a trigger that was mounted again', async () => {
    await render(popover('one'))
    await render(popover('two'))
    const hand = await drawn('#two')
    get('#two').click()
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#two')).toBe(true)
  })
})

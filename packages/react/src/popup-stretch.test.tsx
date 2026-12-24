import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vite-plus/test'

import { setGlassTempo } from '@skylence-ai/liquidglass'

import { GlassButtonGroup, GlassButtonGroupItem } from './button-group.tsx'
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from './dropdown-menu.tsx'
import { GlassSelect } from './select.tsx'
import { byHand, frames } from './test-helpers.ts'

beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve) => {
    link.addEventListener('load', resolve)
  })
  document.head.append(link)
  await loaded
  // (The same motion in half the frames: every one is a draw, and CI draws in software.)
  setGlassTempo('quick')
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
const growing = (): string | undefined => get('[data-glass-popup]').dataset['glassGrowing']
/** The button (or its whole group) takes the pull of the neck. */
const swaying = (selector: string): boolean => 'glassSwaying' in get(selector).dataset

const rows = (
  <GlassDropdownMenuContent>
    <GlassDropdownMenuItem>Copy</GlassDropdownMenuItem>
    <GlassDropdownMenuItem>Paste</GlassDropdownMenuItem>
  </GlassDropdownMenuContent>
)
/** A menu, its trigger made anew for each id. */
const menu = (id: string): ReactNode => (
  <GlassDropdownMenu>
    <GlassDropdownMenuTrigger key={id} id={id} backdrop={scene} style={place}>
      Edit
    </GlassDropdownMenuTrigger>
    {rows}
  </GlassDropdownMenu>
)
/** A menu out of an item of a group, which its owner keeps open. */
const grouped = (open: boolean): ReactNode => (
  <GlassButtonGroup id="g" backdrop={scene} style={{ position: 'absolute', left: 20, top: 20 }}>
    <GlassButtonGroupItem>Cut</GlassButtonGroupItem>
    <GlassDropdownMenu open={open}>
      <GlassDropdownMenuTrigger asChild>
        <GlassButtonGroupItem>More</GlassButtonGroupItem>
      </GlassDropdownMenuTrigger>
      {rows}
    </GlassDropdownMenu>
  </GlassButtonGroup>
)

const roles = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
]

describe('a list out of a button with drawn glass', () => {
  it('swells out of it on a neck, rests beside it, and goes back into it', async () => {
    await render(menu('b'))
    const hand = await drawn('#b')
    get('#b').click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#b')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#b')).toBe(false)
    expect(get('[data-glass-popup]').dataset['glassTier']).toBe('webgl2')
    get('#b').click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#b')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#b')).toBe(false)
    await expect.poll(() => getComputedStyle(get('[data-glass-popup]')).display).toBe('none')
  })

  it('swells out of the whole group from an item of it, opened by its owner', async () => {
    await render(grouped(false))
    const hand = await drawn('#g')
    show(grouped(true))
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#g')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#g')).toBe(false)
    show(grouped(false))
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#g')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#g')).toBe(false)
  })

  it('swells out of a trigger that was mounted again', async () => {
    await render(menu('one'))
    await render(menu('two'))
    const hand = await drawn('#two')
    get('#two').click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#two')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#two')).toBe(false)
  })

  it('a GlassSelect: its list swells out of the control', async () => {
    await render(
      <div style={place}>
        <GlassSelect label="Role" options={roles} backdrop={scene} />
      </div>,
    )
    const control = '[data-glass-select-trigger]'
    const hand = await drawn(control)
    get(control).click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying(control)).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying(control)).toBe(false)
  })
})

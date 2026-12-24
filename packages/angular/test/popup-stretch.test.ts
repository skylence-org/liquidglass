import { signal } from '@angular/core'
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
  GlassSelect,
  setGlassTempo,
} from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it, onTestFinished } from 'vite-plus/test'

import { backdrop, byHand, frames, loadGlassCss, must, removeBackdrops, render } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
  // (The same motion in half the frames: every one is a draw, and CI draws in software.)
  setGlassTempo('quick')
})
afterEach(removeBackdrops)

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
/** The glass `selector` names has drawn: from here on the frames are the test's. */
const drawn = async (selector: string): Promise<ReturnType<typeof byHand>> => {
  await expect.poll(() => get(selector).dataset['glassTier']).toBe('webgl2')
  // (A frame the page has been asked for already is its own: it runs first.)
  const own = frames()
  const hand = byHand()
  onTestFinished(() => {
    hand.stop()
  })
  await own
  return hand
}
const growing = (): string | undefined => get('[data-glass-popup]').dataset['glassGrowing']
/** The button (or its whole group) takes the pull of the neck. */
const swaying = (selector: string): boolean => 'glassSwaying' in get(selector).dataset

const imports = [
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
]
const rows =
  '<div lgGlassDropdownMenuContent><button lgGlassDropdownMenuItem>Copy</button><button lgGlassDropdownMenuItem>Paste</button></div>'
const button =
  '<button lgGlassButton lgGlassDropdownMenuTrigger [id]="name" [backdrop]="scene" style="position:absolute;left:20px;top:20px;width:120px;height:40px">Edit</button>'

const roles = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
]

describe('a list out of a button with drawn glass', () => {
  it('swells out of it on a neck, rests beside it, and goes back into it', async () => {
    await render(`<ng-container lgGlassDropdownMenu>${button}${rows}</ng-container>`, imports, {
      scene: backdrop(),
      name: 'b',
    })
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
    const open = signal(false)
    await render(
      `<div lgGlassButtonGroup id="g" [backdrop]="scene" style="position:absolute;left:20px;top:20px">
        <button lgGlassButtonGroupItem>Cut</button>
        <ng-container lgGlassDropdownMenu [open]="open()">
          <button lgGlassButtonGroupItem lgGlassDropdownMenuTrigger>More</button>${rows}
        </ng-container>
      </div>`,
      imports,
      { scene: backdrop(), open },
    )
    const hand = await drawn('#g')
    open.set(true)
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#g')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#g')).toBe(false)
    open.set(false)
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#g')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#g')).toBe(false)
  })

  it('swells out of a trigger that was mounted again', async () => {
    const names = signal(['one'])
    await render(
      `<ng-container lgGlassDropdownMenu>@for (name of names(); track name) {${button}}${rows}</ng-container>`,
      imports,
      { scene: backdrop(), names },
    )
    names.set(['two'])
    await frames(2)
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
    await render(`<div lgGlassSelect [label]="'Role'" [options]="roles" [backdrop]="scene"></div>`, [GlassSelect], {
      scene: backdrop(),
      roles,
    })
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
